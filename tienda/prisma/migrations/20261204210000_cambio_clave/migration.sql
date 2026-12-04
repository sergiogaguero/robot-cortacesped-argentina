-- Obliga a elegir una contraseña nueva al ingresar (alta o restablecimiento por un admin)
ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
