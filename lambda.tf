#############################################
# LAMBDAS PRINCIPALES - FINANCIERA_APP
#############################################

# --- Lambda REGISTER ---
data "archive_file" "register" {
  type        = "zip"
  source_dir  = "${path.module}/lambdas/register"
  output_path = "${path.module}/lambdas/register.zip"
}

resource "aws_lambda_function" "register_lambda" {
  function_name    = "${var.project_name}-${var.env}-register-lambda"
  handler          = "index.handler"
  runtime          = "nodejs18.x"
  role             = aws_iam_role.lambda_execution.arn
  filename         = data.archive_file.register.output_path
  source_code_hash = data.archive_file.register.output_base64sha256
  timeout          = 10

  environment {
    variables = {
      USER_TABLE_NAME        = aws_dynamodb_table.user.name
      CREATE_REQUEST_SQS_URL = "https://sqs.us-east-1.amazonaws.com/648696431264/financiera_app-dev-create-request-card-sqs"
      NOTIFICATION_SQS_URL   = "https://sqs.us-east-1.amazonaws.com/648696431264/financiera_app-dev-notification-email-sqs"
      SECRETS_ARN            = "arn:aws:secretsmanager:us-east-1:648696431264:secret:financiera_app-dev-password-secret-v2-Y2YY7C"
    }
  }

  tags = local.default_tags
}

# --- Lambda LOGIN ---
data "archive_file" "login" {
  type        = "zip"
  source_dir  = "${path.module}/lambdas/login"
  output_path = "${path.module}/lambdas/login.zip"
}

resource "aws_lambda_function" "login_lambda" {
  function_name    = "${var.project_name}-${var.env}-login-lambda"
  handler          = "index.handler"
  runtime          = "nodejs18.x"
  role             = aws_iam_role.lambda_execution.arn
  filename         = data.archive_file.login.output_path
  source_code_hash = data.archive_file.login.output_base64sha256
  timeout          = 10

  environment {
    variables = {
      USER_TABLE_NAME      = aws_dynamodb_table.user.name
      SECRETS_ARN          = "arn:aws:secretsmanager:us-east-1:648696431264:secret:financiera_app-dev-password-secret-v2-Y2YY7C"
      NOTIFICATION_SQS_URL = "https://sqs.us-east-1.amazonaws.com/648696431264/financiera_app-dev-notification-email-sqs"
    }
  }

  tags = local.default_tags
}

# --- Lambda UPDATE PROFILE ---
data "archive_file" "update" {
  type        = "zip"
  source_dir  = "${path.module}/lambdas/update"
  output_path = "${path.module}/lambdas/update.zip"
}

resource "aws_lambda_function" "update_lambda" {
  function_name    = "${var.project_name}-${var.env}-update-lambda"
  handler          = "index.handler"
  runtime          = "nodejs18.x"
  role             = aws_iam_role.lambda_execution.arn
  filename         = data.archive_file.update.output_path
  source_code_hash = data.archive_file.update.output_base64sha256
  timeout          = 10

  environment {
    variables = {
      USER_TABLE_NAME        = aws_dynamodb_table.user.name
      CREATE_REQUEST_SQS_URL = "https://sqs.us-east-1.amazonaws.com/648696431264/financiera_app-dev-create-request-card-sqs"
      NOTIFICATION_SQS_URL   = "https://sqs.us-east-1.amazonaws.com/648696431264/financiera_app-dev-notification-email-sqs"
      SECRETS_ARN            = "arn:aws:secretsmanager:us-east-1:648696431264:secret:financiera_app-dev-password-secret-v2-Y2YY7C"
    }
  }

  tags = local.default_tags
}

# --- Lambda GET PROFILE ---
data "archive_file" "get_profile" {
  type        = "zip"
  source_dir  = "${path.module}/lambdas/get-profile"
  output_path = "${path.module}/lambdas/get-profile.zip"
}

resource "aws_lambda_function" "get_profile_lambda" {
  function_name    = "${var.project_name}-${var.env}-get-profile-lambda"
  handler          = "index.handler"
  runtime          = "nodejs18.x"
  role             = aws_iam_role.lambda_execution.arn
  filename         = data.archive_file.get_profile.output_path
  source_code_hash = data.archive_file.get_profile.output_base64sha256
  timeout          = 10

  environment {
    variables = {
      USER_TABLE_NAME        = aws_dynamodb_table.user.name
      CREATE_REQUEST_SQS_URL = "https://sqs.us-east-1.amazonaws.com/648696431264/financiera_app-dev-create-request-card-sqs"
      NOTIFICATION_SQS_URL   = "https://sqs.us-east-1.amazonaws.com/648696431264/financiera_app-dev-notification-email-sqs"
      SECRETS_ARN            = "arn:aws:secretsmanager:us-east-1:648696431264:secret:financiera_app-dev-password-secret-v2-Y2YY7C"
    }
  }

  tags = local.default_tags
}

# --- Lambda UPLOAD AVATAR ---
data "archive_file" "upload_avatar" {
  type        = "zip"
  source_dir  = "${path.module}/lambdas/upload-avatar"
  output_path = "${path.module}/lambdas/upload-avatar.zip"
}

resource "aws_lambda_function" "upload_avatar_lambda" {
  function_name    = "${var.project_name}-${var.env}-upload-avatar-lambda"
  handler          = "index.handler"
  runtime          = "nodejs18.x"
  role             = aws_iam_role.lambda_execution.arn
  filename         = data.archive_file.upload_avatar.output_path
  source_code_hash = data.archive_file.upload_avatar.output_base64sha256
  timeout          = 10

  environment {
    variables = {
      USER_TABLE_NAME        = aws_dynamodb_table.user.name
      CREATE_REQUEST_SQS_URL = "https://sqs.us-east-1.amazonaws.com/648696431264/financiera_app-dev-create-request-card-sqs"
      NOTIFICATION_SQS_URL   = "https://sqs.us-east-1.amazonaws.com/648696431264/financiera_app-dev-notification-email-sqs"
      SECRETS_ARN            = "arn:aws:secretsmanager:us-east-1:648696431264:secret:financiera_app-dev-password-secret-v2-Y2YY7C"
    }
  }

  tags = local.default_tags
}
