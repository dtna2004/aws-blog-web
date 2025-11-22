import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto"; // Dùng thư viện có sẵn thay vì 'uuid'

// --- CẤU HÌNH ---
const REGION = "ap-southeast-2"; // Đảm bảo đúng Region bạn đang tạo Lambda
const BLOGS_TABLE = "Blogs";
const COMMENTS_TABLE = "Comments";
const BUCKET_NAME = "my-blog-images-adeptraipro-2024"; // Thay TÊN BUCKET S3 của bạn vào đây

// KẾT NỐI AWS
const ddbClient = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(ddbClient);
const s3Client = new S3Client({ region: REGION });

// HÀM TRẢ VỀ KẾT QUẢ
const sendRes = (status, body) => {
  return {
    statusCode: status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "OPTIONS,POST,GET"
    },
    body: JSON.stringify(body),
  };
};

// MAIN HANDLER
export const handler = async (event) => {
  console.log("Event:", JSON.stringify(event));
  
  // Xử lý sự kiện HTTP từ API Gateway
  const { httpMethod, path } = event;
  // Nếu test trực tiếp trong Lambda Console thì body có thể là JSON sẵn, 
  // còn qua API Gateway thì body là chuỗi string.
  let body = {};
  if (event.body) {
      try {
          body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
      } catch (e) {
          console.log("Lỗi parse body:", e);
      }
  }

  try {
    // 1. LẤY DANH SÁCH BÀI VIẾT (GET /blogs)
    if ((httpMethod === "GET" && path === "/blogs") || event.routeKey === "GET /blogs") {
      const command = new ScanCommand({ TableName: BLOGS_TABLE });
      const response = await docClient.send(command);
      // Sắp xếp theo thời gian
      const sortedItems = (response.Items || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return sendRes(200, sortedItems);
    }

    // 2. TẠO BÀI VIẾT MỚI (POST /blogs)
    if ((httpMethod === "POST" && path === "/blogs") || event.routeKey === "POST /blogs") {
      if (body.adminSecret !== "123456") { 
        return sendRes(401, { message: "Sai mật khẩu Admin!" });
      }

      const newItem = {
        id: randomUUID(), // Tạo ID ngẫu nhiên
        title: body.title,
        content: body.content,
        imageUrl: body.imageUrl,
        createdAt: new Date().toISOString()
      };

      await docClient.send(new PutCommand({ TableName: BLOGS_TABLE, Item: newItem }));
      return sendRes(201, { message: "Đăng bài thành công!", item: newItem });
    }

    // 3. LẤY COMMENT (GET /comments)
    if ((httpMethod === "GET" && path === "/comments") || event.routeKey === "GET /comments") {
        const blogId = event.queryStringParameters?.blogId;
        if(!blogId) return sendRes(400, { message: "Thiếu blogId" });

        const command = new QueryCommand({
            TableName: COMMENTS_TABLE,
            KeyConditionExpression: "blogId = :bid",
            ExpressionAttributeValues: { ":bid": blogId }
        });
        const response = await docClient.send(command);
        return sendRes(200, response.Items || []);
    }

    // 4. VIẾT COMMENT (POST /comments)
    if ((httpMethod === "POST" && path === "/comments") || event.routeKey === "POST /comments") {
        const newComment = {
            blogId: body.blogId,
            commentId: randomUUID(),
            username: body.username || "Anonymous",
            text: body.text,
            createdAt: new Date().toISOString()
        };
        await docClient.send(new PutCommand({ TableName: COMMENTS_TABLE, Item: newComment }));
        return sendRes(201, { message: "Comment thành công!", item: newComment });
    }

    // 5. LẤY URL UPLOAD ẢNH (POST /upload-url)
    if ((httpMethod === "POST" && path === "/upload-url") || event.routeKey === "POST /upload-url") {
        const fileName = `${randomUUID()}.jpg`;
        const command = new PutObjectCommand({
            Bucket: BUCKET_NAME,
            Key: fileName,
            ContentType: "image/jpeg"
        });
        
        const url = await getSignedUrl(s3Client, command, { expiresIn: 300 });
        const imageUrl = `https://${BUCKET_NAME}.s3.amazonaws.com/${fileName}`;
        
        return sendRes(200, { uploadUrl: url, imageUrl: imageUrl });
    }

    return sendRes(404, { message: "Route not found", path: path, method: httpMethod });

  } catch (error) {
    console.error(error);
    return sendRes(500, { message: "Internal Server Error", error: error.toString() });
  }
};