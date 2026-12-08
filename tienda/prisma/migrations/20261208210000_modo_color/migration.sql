-- Modo claro u oscuro del panel, por usuario. Por defecto, claro.
ALTER TABLE "User" ADD COLUMN "colorMode" TEXT NOT NULL DEFAULT 'light';
