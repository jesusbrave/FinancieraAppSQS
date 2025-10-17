# secrets.tf - Secret con password-pepper y jwt secret

resource "aws_secretsmanager_secret" "password_secret" {
  name        = "${var.project_name}-${var.env}-password-secret-v2"
  description = "Secret for storing user passwords and JWT keys for ${var.project_name}"
}

# Version con el contenido JSON que las lambdas esperan
resource "aws_secretsmanager_secret_version" "password_secret_version" {
  secret_id = aws_secretsmanager_secret.password_secret.id
  secret_string = jsonencode({
    passwordSecret = "example-pepper-change-me"
    jwtSecret      = "example-jwt-secret-change-me"
  })
}
