// register/index.js
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcryptjs");
const { SecretsManagerClient, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager");
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand } = require("@aws-sdk/lib-dynamodb");
const { SQSClient, SendMessageCommand } = require("@aws-sdk/client-sqs");

const REGION = process.env.AWS_REGION || "us-east-1";
const SECRETS_ARN = process.env.SECRETS_ARN;
const USER_TABLE = process.env.USER_TABLE_NAME;
const CREATE_REQUEST_SQS = process.env.CREATE_REQUEST_SQS_URL;
const NOTIFICATION_SQS = process.env.NOTIFICATION_SQS_URL;

if (!USER_TABLE || !SECRETS_ARN || !CREATE_REQUEST_SQS || !NOTIFICATION_SQS) {
  console.warn("Warning: some env vars may be missing (USER_TABLE_NAME, SECRETS_ARN, CREATE_REQUEST_SQS_URL, NOTIFICATION_SQS_URL).");
}

const secretsClient = new SecretsManagerClient({ region: REGION });
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));
const sqs = new SQSClient({ region: REGION });

let cachedSecrets = null;
async function loadSecrets() {
  if (cachedSecrets) return cachedSecrets;
  if (!SECRETS_ARN) throw new Error("SECRETS_ARN not configured");
  const cmd = new GetSecretValueCommand({ SecretId: SECRETS_ARN });
  const res = await secretsClient.send(cmd);
  const json = res.SecretString ? JSON.parse(res.SecretString) : {};
  // Expecting keys: { jwtSecret: "...", passwordSecret: "..." }
  cachedSecrets = json;
  return cachedSecrets;
}

exports.handler = async (event) => {
  try {
    const body = event.body ? JSON.parse(event.body) : event;
    const { name, lastName, email, password, document } = body || {};

    if (!name || !lastName || !email || !password || !document) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: "Missing required fields" }),
      };
    }

    const secrets = await loadSecrets();
    const pepper = secrets.passwordSecret || "";

    // hash password (password + pepper)
    const hashed = await bcrypt.hash(password + pepper, 10);

    const userId = uuidv4();
    const item = {
      uuid: userId,
      document: document,
      name,
      lastName,
      email,
      password: hashed,
      address: "",
      phone: "",
      image: ""
    };

    // save to Dynamo (using DocClient PutCommand)
    await ddb.send(new PutCommand({
      TableName: USER_TABLE,
      Item: item
    }));

    // Send two messages to create-request-card (DEBIT + CREDIT)
    const msgDebit = { userId, request: "DEBIT" };
    const msgCredit = { userId, request: "CREDIT" };

    await sqs.send(new SendMessageCommand({
      QueueUrl: CREATE_REQUEST_SQS,
      MessageBody: JSON.stringify(msgDebit)
    }));

    await sqs.send(new SendMessageCommand({
      QueueUrl: CREATE_REQUEST_SQS,
      MessageBody: JSON.stringify(msgCredit)
    }));

    // Send WELCOME notification
    const welcome = { type: "WELCOME", userId, email };
    await sqs.send(new SendMessageCommand({
      QueueUrl: NOTIFICATION_SQS,
      MessageBody: JSON.stringify(welcome)
    }));

    // Return item (as spec expects)
    return {
      statusCode: 200,
      body: JSON.stringify(item)
    };

  } catch (err) {
    console.error("Register error:", err);
    return { statusCode: 500, body: JSON.stringify({ message: "Internal Error" }) };
  }
};
