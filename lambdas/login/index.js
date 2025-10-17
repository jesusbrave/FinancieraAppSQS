// login/index.js
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { SecretsManagerClient, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager");
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, QueryCommand } = require("@aws-sdk/lib-dynamodb");
const { SQSClient, SendMessageCommand } = require("@aws-sdk/client-sqs");

const REGION = process.env.AWS_REGION || "us-east-1";
const SECRETS_ARN = process.env.SECRETS_ARN;
const USER_TABLE = process.env.USER_TABLE_NAME;
const NOTIFICATION_SQS = process.env.NOTIFICATION_SQS_URL;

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
  cachedSecrets = json;
  return cachedSecrets;
}

exports.handler = async (event) => {
  try {
    const body = event.body ? JSON.parse(event.body) : event;
    const { email, password } = body || {};

    if (!email || !password) {
      return { statusCode: 400, body: JSON.stringify({ message: "Missing email or password" }) };
    }

    // Query by email using GSI "email-index"
    const q = {
      TableName: USER_TABLE,
      IndexName: "email-index",
      KeyConditionExpression: "email = :e",
      ExpressionAttributeValues: { ":e": email }
    };

    const res = await ddb.send(new QueryCommand(q));
    const user = (res.Items && res.Items.length) ? res.Items[0] : null;

    if (!user) {
      return { statusCode: 401, body: JSON.stringify({ message: "Invalid credentials" }) };
    }

    const secrets = await loadSecrets();
    const pepper = secrets.passwordSecret || "";

    const valid = await bcrypt.compare(password + pepper, user.password);
    if (!valid) {
      return { statusCode: 401, body: JSON.stringify({ message: "Invalid credentials" }) };
    }

    const jwtSecret = secrets.jwtSecret || "default-jwt-secret";
    const token = jwt.sign({ userId: user.uuid, email: user.email }, jwtSecret, { expiresIn: "1h" });

    // Enqueue USER.LOGIN notification
    const notify = { type: "USER.LOGIN", userId: user.uuid, email: user.email };
    if (NOTIFICATION_SQS) {
      await sqs.send(new SendMessageCommand({
        QueueUrl: NOTIFICATION_SQS,
        MessageBody: JSON.stringify(notify)
      }));
    }

    return { statusCode: 200, body: JSON.stringify({ token }) };

  } catch (err) {
    console.error("Login error:", err);
    return { statusCode: 500, body: JSON.stringify({ message: "Internal Error" }) };
  }
};
