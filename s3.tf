# s3.tf - Buckets S3 usados por el proyecto (avatars, email_templates, transaction_reports)

# Avatares de usuario (user-service upload)
resource "aws_s3_bucket" "avatars" {
  bucket        = "${replace(var.project_name, "_", "-")}-${var.env}-avatars"
  force_destroy = true
}

# Plantillas HTML para notificaciones (notification-service)
resource "aws_s3_bucket" "email_templates" {
  bucket        = "${replace(var.project_name, "_", "-")}-${var.env}-templates-email-notification"
  force_destroy = false
}

# Reportes de transacciones (card-service)
resource "aws_s3_bucket" "transaction_reports" {
  bucket        = "${replace(var.project_name, "_", "-")}-${var.env}-transactions-report-bucket"
  force_destroy = false
}

# Bloqueo público por seguridad (todos privados por defecto) - email_templates y transaction_reports quedan bloqueados
resource "aws_s3_bucket_public_access_block" "email_templates" {
  bucket                  = aws_s3_bucket.email_templates.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_public_access_block" "transaction_reports" {
  bucket                  = aws_s3_bucket.transaction_reports.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Para avatars: permitimos objetos públicos solo en avatars/* (útil para URLs públicas)
resource "aws_s3_bucket_public_access_block" "avatars" {
  bucket = aws_s3_bucket.avatars.id
  # Permitimos ACL/policy para exponer objetos (solo si queremos URL pública)
  block_public_acls       = false
  block_public_policy     = false
  ignore_public_acls      = false
  restrict_public_buckets = false
}

# Policy para permitir GetObject público solo en objetos bajo avatars/*
data "aws_iam_policy_document" "avatars_policy" {
  statement {
    sid    = "AllowGetObjectForAvatars"
    effect = "Allow"
    principals {
      identifiers = ["*"]
      type        = "AWS"
    }
    actions = ["s3:GetObject"]
    resources = [
      "${aws_s3_bucket.avatars.arn}/*"
    ]
    # Nota: condición opcional si quieres limitar por prefijo; la dejamos abierta sobre el bucket/*.
  }
}

resource "aws_s3_bucket_policy" "avatars_policy" {
  bucket = aws_s3_bucket.avatars.id
  policy = data.aws_iam_policy_document.avatars_policy.json
}
