// index.js - Lambda update user (AWS SDK v3 + lib-dynamodb)
// Requisitos: env vars USER_TABLE_NAME (ej: financiera_app-user-table), AWS_REGION (opcional), NOTIFICATION_SQS_URL (opcional)

const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, UpdateCommand, QueryCommand } = require("@aws-sdk/lib-dynamodb");
const { SQSClient, SendMessageCommand } = require("@aws-sdk/client-sqs");

const REGION = (process.env.AWS_REGION || "us-east-1").trim();
const USER_TABLE = (process.env.USER_TABLE_NAME || "").trim();
const NOTIFICATION_SQS = (process.env.NOTIFICATION_SQS_URL || "").trim();

console.log("ENV CHECK:", { REGION, USER_TABLE, NOTIFICATION_SQS });

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));
const sqs = new SQSClient({ region: REGION });

/** Safe JSON parse */
function safeParseJSON(input) {
  if (!input) return null;
  if (typeof input === "object") return input;
  if (typeof input !== "string") return null;
  try {
    return JSON.parse(input);
  } catch {
    try {
      const unescaped = input.replace(/\\\\/g, "\\").replace(/\\"/g, '"');
      return JSON.parse(unescaped);
    } catch {
      return null;
    }
  }
}

/** Busca un item por uuid (devuelve el primer item si hay varios) */
async function findItemByUuid(uuid) {
  if (!USER_TABLE) throw new Error("USER_TABLE not configured");
  const q = {
    TableName: USER_TABLE,
    KeyConditionExpression: "#u = :u",
    ExpressionAttributeNames: { "#u": "uuid" },
    ExpressionAttributeValues: { ":u": uuid },
    Limit: 1
  };
  const res = await ddb.send(new QueryCommand(q));
  return res.Items && res.Items.length ? res.Items[0] : null;
}

exports.handler = async (event) => {
  console.log("EVENT:", JSON.stringify(event, null, 2));

  try {
    // Validar env var esencial
    if (!USER_TABLE) {
      console.error("Server misconfigured: missing USER_TABLE_NAME env var");
      return { statusCode: 500, body: JSON.stringify({ message: "Server misconfigured: missing USER_TABLE_NAME" }) };
    }

    // Normalizar pathParameters
    let pathParams = event.pathParameters;
    if (typeof pathParams === "string") {
      pathParams = safeParseJSON(pathParams) || {};
    }
    pathParams = pathParams || {};

    // Extraer uuid (soporta user_id, userId, uuid y algunos authorizers)
    const rawUuid = (
      pathParams.user_id ||
      pathParams.userId ||
      pathParams.uuid ||
      event.userId ||
      event.requestContext?.authorizer?.principalId ||
      ""
    ).toString();
    const uuid = rawUuid.trim();
    if (!uuid) {
      return { statusCode: 400, body: JSON.stringify({ message: "Missing userId in path" }) };
    }

    // Normalizar body
    let body = {};
    if (event.body) {
      const parsed = safeParseJSON(event.body);
      body = parsed || {};
    }

    // Obtener/normalizar document si viene en pathParams
    let document = (pathParams.document || "").toString().trim();

    // Si no vino document, intentar obtener el item (para conseguir el document)
    if (!document) {
      const found = await findItemByUuid(uuid);
      if (!found) {
        return { statusCode: 404, body: JSON.stringify({ message: "User not found" }) };
      }
      if (!found.document) {
        return { statusCode: 500, body: JSON.stringify({ message: "User found but item missing 'document' attribute" }) };
      }
      document = String(found.document).trim();
    }

    // Construir updates permitidos
    const updates = {};
    if (body.hasOwnProperty("address")) updates.address = body.address;
    if (body.hasOwnProperty("phone")) updates.phone = body.phone;

    if (Object.keys(updates).length === 0) {
      return { statusCode: 400, body: JSON.stringify({ message: "Nothing to update" }) };
    }

    // Preparar UpdateExpression dinámico
    const ExpressionAttributeNames = {};
    const ExpressionAttributeValues = {};
    const parts = [];
    let i = 0;
    for (const k of Object.keys(updates)) {
      i++;
      const nameKey = `#k${i}`;
      const valKey = `:v${i}`;
      ExpressionAttributeNames[nameKey] = k;
      ExpressionAttributeValues[valKey] = updates[k];
      parts.push(`${nameKey} = ${valKey}`);
    }
    const UpdateExpression = "SET " + parts.join(", ");

    // Construir Key (la tabla tiene PK=uuid y SK=document)
    const Key = { uuid };
    if (document) Key.document = document;

    const params = {
      TableName: USER_TABLE,
      Key,
      UpdateExpression,
      ExpressionAttributeNames,
      ExpressionAttributeValues,
      ReturnValues: "ALL_NEW",
    };

    console.log("DynamoDB Update params:", JSON.stringify({ TableName: params.TableName, Key: params.Key, UpdateExpression: params.UpdateExpression }));

    // Ejecutar Update
    const updated = await ddb.send(new UpdateCommand(params));
    const attributes = updated.Attributes || {};

    // Enviar notificación SQS si aplica (no falla la operación principal si SQS falla)
    if (NOTIFICATION_SQS) {
      const notify = { type: "USER.UPDATE", userId: uuid, document, updates: Object.keys(updates) };
      try {
        await sqs.send(new SendMessageCommand({ QueueUrl: NOTIFICATION_SQS, MessageBody: JSON.stringify(notify) }));
      } catch (sqsErr) {
        console.warn("SQS send failed (ignored):", sqsErr && (sqsErr.message || sqsErr));
      }
    }

    return { statusCode: 200, body: JSON.stringify({ message: "Updated", item: attributes }) };
  } catch (err) {
    console.error("Update error full:", err, err && err.$metadata ? err.$metadata : "");
    const msg = (err && (err.message || err.name)) || "Unknown error";
    return { statusCode: 500, body: JSON.stringify({ message: "Internal Error", error: msg }) };
  }
};
