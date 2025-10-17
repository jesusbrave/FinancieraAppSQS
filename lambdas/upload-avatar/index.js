const { v4: uuidv4 } = require("uuid");
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  UpdateCommand,
  ScanCommand,
} = require("@aws-sdk/lib-dynamodb");

const REGION = process.env.AWS_REGION || "us-east-1";
const S3_BUCKET = process.env.S3_BUCKET_NAME;
const USER_TABLE = process.env.USER_TABLE_NAME;

const s3 = new S3Client({ region: REGION });
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));

// Busca un usuario por documento (sin límite)
async function findUserByDocument(document) {
  const params = {
    TableName: USER_TABLE,
    FilterExpression: "#d = :doc",
    ExpressionAttributeNames: { "#d": "document" },
    ExpressionAttributeValues: { ":doc": document },
  };

  const res = await ddb.send(new ScanCommand(params));
  return res.Items && res.Items.length > 0 ? res.Items[0] : null;
}

exports.handler = async (event) => {
  console.log("EVENT:", JSON.stringify(event, null, 2));

  try {
    const document = event.pathParameters?.document;
    const body = event.body ? JSON.parse(event.body) : {};

    if (!document) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: "Missing document in path" }),
      };
    }

    if (!body.image || !body.fileType) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: "Missing image or fileType" }),
      };
    }

    // Buscar usuario por documento
    const user = await findUserByDocument(document);
    if (!user) {
      return {
        statusCode: 404,
        body: JSON.stringify({ message: "User not found" }),
      };
    }

    // Validar tipo de archivo
    const allowed = ["image/jpeg", "image/png", "image/jpg"];
    if (!allowed.includes(body.fileType)) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: "Invalid fileType" }),
      };
    }

    // Crear nombre único
    const ext = body.fileType.split("/")[1];
    const filename = `avatars/${uuidv4()}-${document}.${ext}`;
    const buffer = Buffer.from(body.image, "base64");

    // Subir imagen a S3
    await s3.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: filename,
        Body: buffer,
        ContentType: body.fileType,
      })
    );

    const imageUrl = `https://${S3_BUCKET}.s3.amazonaws.com/${encodeURIComponent(filename)}`;

    // Actualizar registro en DynamoDB
    const params = {
      TableName: USER_TABLE,
      Key: { document: user.document },
      UpdateExpression: "SET #img = :img",
      ExpressionAttributeNames: { "#img": "image" },
      ExpressionAttributeValues: { ":img": filename },
      ReturnValues: "ALL_NEW",
    };

    const updated = await ddb.send(new UpdateCommand(params));

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: "Avatar uploaded successfully",
        imageUrl,
        updated: updated.Attributes,
      }),
    };
  } catch (err) {
    console.error("Upload avatar error:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({
        message: "Internal server error",
        error: err.message,
      }),
    };
  }
};
