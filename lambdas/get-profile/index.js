// get-profile/index.js (fixed)
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const {
  DynamoDBDocumentClient,
  GetCommand,
  ScanCommand
} = require("@aws-sdk/lib-dynamodb");

const REGION = process.env.AWS_REGION || "us-east-1";
const USER_TABLE = process.env.USER_TABLE_NAME;
const S3_BUCKET = process.env.S3_BUCKET_NAME || "";

console.log("ENV CHECK:", {
  REGION,
  USER_TABLE_NAME: USER_TABLE,
  S3_BUCKET_NAME: S3_BUCKET
});

if (!USER_TABLE) {
  console.warn("USER_TABLE_NAME no está configurada. Setea la variable de entorno USER_TABLE_NAME.");
}

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));

function sanitizeId(raw) {
  if (raw === undefined || raw === null) return "";
  try {
    raw = decodeURIComponent(raw);
  } catch (e) {
    // ignore decode error and use raw
  }
  return String(raw).replace(/[\r\n]+/g, "").trim();
}

// Intenta GetCommand probando el valor como string y (si aplica) como Number
async function getByKey(keyName, value) {
  if (!USER_TABLE) return null;

  const candidates = [value];
  const numeric = /^-?\d+$/.test(value);
  if (numeric) candidates.push(Number(value));

  for (const v of candidates) {
    const params = {
      TableName: USER_TABLE,
      Key: { [keyName]: v }
    };
    try {
      const res = await ddb.send(new GetCommand(params));
      console.log(`Get by key (${keyName}) with value (${typeof v}):`, JSON.stringify(res, null, 2));
      if (res.Item) return res.Item;
    } catch (err) {
      console.error(`Get by key (${keyName}) error for value (${v}):`, err);
    }
  }
  return null;
}

// Scan paginado como último recurso. Trata valores string y number.
async function scanFallback(value) {
  if (!USER_TABLE) return null;

  const numeric = /^-?\d+$/.test(value);
  const exprNames = { "#d": "document", "#u": "user_id" };
  const exprValues = { ":v": value };
  let filterExpr = "(#d = :v) OR (#u = :v)";

  if (numeric) {
    exprValues[":n"] = Number(value);
    filterExpr = "(#d = :v) OR (#u = :v) OR (#d = :n) OR (#u = :n)";
  }

  const params = {
    TableName: USER_TABLE,
    FilterExpression: filterExpr,
    ExpressionAttributeNames: exprNames,
    ExpressionAttributeValues: exprValues
    // NOTA: no Limit aquí; se pagina hasta encontrar la coincidencia
  };

  try {
    let lastKey = undefined;
    do {
      if (lastKey) params.ExclusiveStartKey = lastKey;
      const res = await ddb.send(new ScanCommand(params));

      console.log("Scan page result:", JSON.stringify({ ScannedCount: res.ScannedCount, Count: res.Count, HasMore: !!res.LastEvaluatedKey }));

      if (res.Items && res.Items.length) {
        // Intentamos encontrar la mejor coincidencia en esta página
        const found = res.Items.find(it => {
          if (!it) return false;
          // comprueba string matches
          if (String(it.document) === String(value)) return true;
          if (String(it.user_id) === String(value)) return true;
          // si es numérico, compara como número también
          if (numeric) {
            if (Number(it.document) === Number(value)) return true;
            if (Number(it.user_id) === Number(value)) return true;
          }
          return false;
        });

        if (found) return found;
      }

      lastKey = res.LastEvaluatedKey;
    } while (lastKey);

    return null;
  } catch (err) {
    console.error("Scan fallback error:", err);
    return null;
  }
}

exports.handler = async (event) => {
  console.log("EVENT:", JSON.stringify(event, null, 2));

  try {
    const rawId = event.pathParameters?.user_id;
    console.log("raw path user_id:", JSON.stringify(rawId));

    const id = sanitizeId(rawId);
    console.log("sanitized user_id:", JSON.stringify(id));

    if (!id) {
      return {
        statusCode: 400,
        body: JSON.stringify({ message: "Missing or invalid document in path" })
      };
    }

    // 1) Intentamos Get por 'user_id'
    let item = await getByKey("user_id", id);

    // 2) Si no se encontró, intentamos Get por 'document'
    if (!item) {
      item = await getByKey("document", id);
    }

    // 3) Último recurso: scan paginado (ineficiente)
    if (!item) {
      item = await scanFallback(id);
    }

    if (!item) {
      return {
        statusCode: 404,
        body: JSON.stringify({ message: "User not found" })
      };
    }

    let imageUrl = item.image || "";
    if (imageUrl && !imageUrl.startsWith("http") && S3_BUCKET) {
      imageUrl = `https://${S3_BUCKET}.s3.amazonaws.com/${encodeURIComponent(imageUrl)}`;
    }

    const response = {
      name: item.name || "",
      lastName: item.lastName || "",
      email: item.email || "",
      password: item.password || "",
      document: item.document || "",
      address: item.address || "",
      phone: item.phone || "",
      image: imageUrl
    };

    return { statusCode: 200, body: JSON.stringify(response) };
  } catch (err) {
    console.error("Get profile error:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ message: "Internal Error", error: err.message })
    };
  }
};
