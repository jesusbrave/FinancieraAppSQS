#############################################
# TAGS GLOBALES
#############################################

locals {
  default_tags = {
    Project = var.project_name
    Env     = var.env
    Owner   = var.owner
  }
}
