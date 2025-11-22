// ⚠️ THAY URL API GATEWAY CỦA BẠN VÀO ĐÂY
const API_URL = "https://joey75awag.execute-api.ap-southeast-2.amazonaws.com"; 

// ============================
// 1. LOGIC TRANG CHỦ
// ============================
if (document.getElementById('blog-list')) {
    fetchBlogs("All"); 
}

function filterBlogs() {
    const cat = document.getElementById('filter-category').value;
    fetchBlogs(cat);
}

async function fetchBlogs(category = "All") {
    const container = document.getElementById('blog-list');
    if(!container) return;
    
    container.innerHTML = '';
    document.getElementById('loading').style.display = 'block';

    try {
        let url = `${API_URL}/blogs`;
        if (category && category !== "All") url += `?category=${category}`;

        const res = await fetch(url);
        const blogs = await res.json();
        
        document.getElementById('loading').style.display = 'none';
        
        if (blogs.length === 0) {
            container.innerHTML = '<p>Không có bài viết nào.</p>';
            return;
        }

        container.innerHTML = blogs.map(blog => `
            <div class="card" onclick="openModal('${blog.id}', '${blog.title}', '${blog.imageUrl}', '${encodeURIComponent(blog.content)}', '${blog.category}')">
                <img src="${blog.imageUrl}" alt="${blog.title}">
                <div class="card-body">
                    <span class="cat-tag">${blog.category || 'Xe'}</span>
                    <h3>${blog.title}</h3>
                    <p class="card-date">${new Date(blog.createdAt).toLocaleDateString()}</p>
                </div>
            </div>
        `).join('');
    } catch (err) {
        console.error(err);
        document.getElementById('loading').textContent = "Lỗi tải dữ liệu.";
    }
}

// ============================
// 2. LOGIC ĐĂNG KÝ NHẬN TIN (Đã gắn vào window để tránh lỗi undefined)
// ============================
window.subscribeNewsletter = async function() {
    const emailInput = document.getElementById('sub-email');
    const email = emailInput.value;
    
    if (!email || !email.includes('@')) {
        alert("Vui lòng nhập email hợp lệ!");
        return;
    }

    const btn = window.event.target; 
    const originalText = btn.innerText;
    btn.innerText = "Đang gửi...";
    btn.disabled = true;

    try {
        const res = await fetch(`${API_URL}/subscribe`, {
            method: 'POST',
            body: JSON.stringify({ email: email })
        });
        
        if (res.status === 200) {
            alert("Thành công! Vui lòng mở Email và xác nhận.");
            emailInput.value = '';
        } else {
            alert("Lỗi gửi yêu cầu.");
        }
    } catch (err) {
        alert("Lỗi kết nối.");
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
};

// ============================
// 3. LOGIC MODAL & COMMENT
// ============================
let currentBlogId = null;
const modal = document.getElementById('blog-modal');

window.openModal = function(id, title, img, content, category) {
    currentBlogId = id;
    document.getElementById('modal-title').innerText = title;
    document.getElementById('modal-image').src = img;
    document.getElementById('modal-content').innerText = decodeURIComponent(content);
    document.getElementById('modal-category').innerText = category || "Xe";
    modal.style.display = "block";
    fetchComments(id);
}

document.querySelector('.close')?.addEventListener('click', () => { modal.style.display = "none"; });
window.onclick = function(e) { if (e.target == modal) modal.style.display = "none"; }

async function fetchComments(blogId) {
    const list = document.getElementById('comments-list');
    list.innerHTML = "Đang tải...";
    const res = await fetch(`${API_URL}/comments?blogId=${blogId}`);
    const comments = await res.json();
    list.innerHTML = comments.length ? comments.map(c => `<div class="comment-item"><span class="comment-user">${c.username}:</span> ${c.text}</div>`).join('') : '<p>Chưa có bình luận.</p>';
}

window.submitComment = async function() {
    const user = document.getElementById('cmt-user').value;
    const text = document.getElementById('cmt-text').value;
    if(!text) return alert("Nhập nội dung!");

    await fetch(`${API_URL}/comments`, {
        method: 'POST',
        body: JSON.stringify({ blogId: currentBlogId, username: user, text: text })
    });
    document.getElementById('cmt-text').value = '';
    fetchComments(currentBlogId);
}

// ============================
// 4. LOGIC ADMIN (ĐĂNG & XÓA)
// ============================
const createForm = document.getElementById('create-post-form');
if (createForm) {
    // Xử lý Đăng bài
    createForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = document.getElementById('btn-submit');
        const status = document.getElementById('status-msg');
        btn.disabled = true;
        btn.innerText = "Đang xử lý...";

        try {
            const secret = document.getElementById('admin-secret').value;
            const title = document.getElementById('post-title').value;
            const content = document.getElementById('post-content').value;
            const category = document.getElementById('post-category').value;
            const fileInput = document.getElementById('post-image');
            
            if(fileInput.files.length === 0) throw new Error("Chưa chọn ảnh!");

            status.innerText = "Đang tải ảnh lên S3...";
            const urlRes = await fetch(`${API_URL}/upload-url`, { method: 'POST' });
            const { uploadUrl, imageUrl } = await urlRes.json();

            await fetch(uploadUrl, { method: 'PUT', headers: { "Content-Type": "image/jpeg" }, body: fileInput.files[0] });

            status.innerText = "Đang lưu bài...";
            const saveRes = await fetch(`${API_URL}/blogs`, {
                method: 'POST',
                body: JSON.stringify({ adminSecret: secret, title, content, imageUrl, category })
            });

            if(saveRes.status === 401) throw new Error("Sai mật khẩu Admin!");
            alert("Thành công!");
            window.location.href = "index.html";

        } catch (err) {
            alert("Lỗi: " + err.message);
            btn.disabled = false;
            btn.innerText = "Đăng bài";
            status.innerText = "";
        }
    });
}

// Hàm tải danh sách bài để xóa
window.loadAdminBlogs = async function() {
    const listDiv = document.getElementById('admin-blog-list');
    listDiv.innerHTML = "Đang tải danh sách...";
    
    try {
        const res = await fetch(`${API_URL}/blogs`);
        const blogs = await res.json();

        if (blogs.length === 0) {
            listDiv.innerHTML = "<p>Chưa có bài viết nào.</p>";
            return;
        }

        listDiv.innerHTML = blogs.map(blog => `
            <div class="admin-post-item">
                <div class="post-info">
                    <strong>${blog.title}</strong>
                    <br><small>${new Date(blog.createdAt).toLocaleDateString()} - ${blog.category}</small>
                </div>
                <button class="btn-delete" onclick="deleteBlog('${blog.id}')">Xóa</button>
            </div>
        `).join('');
    } catch (err) {
        console.error(err);
        listDiv.innerHTML = "Lỗi kết nối.";
    }
}

// Hàm Xóa bài viết
window.deleteBlog = async function(id) {
    const secret = document.getElementById('admin-secret').value;
    if (!secret) {
        alert("Vui lòng nhập Mật khẩu Admin vào ô mật khẩu phía trên để xác thực!");
        document.getElementById('admin-secret').focus();
        return;
    }
    
    if (!confirm("Bạn có chắc chắn muốn XÓA bài này? Không thể hoàn tác!")) return;

    const btn = window.event.target;
    btn.innerText = "...";
    btn.disabled = true;

    try {
        const res = await fetch(`${API_URL}/blogs`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminSecret: secret, id: id })
        });

        const data = await res.json();
        if (res.status === 200) {
            alert("Đã xóa thành công!");
            loadAdminBlogs(); // Tải lại danh sách
        } else {
            alert("Lỗi: " + data.message);
            btn.innerText = "Xóa";
            btn.disabled = false;
        }
    } catch (err) {
        alert("Lỗi kết nối: " + err.message);
        btn.innerText = "Xóa";
        btn.disabled = false;
    }
}