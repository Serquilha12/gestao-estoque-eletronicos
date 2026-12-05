-- ==============================================================================
-- SISTEMA DE GESTÃO DE ESTOQUE, POS E GARANTIAS - TECHSTORE MZ (LOJA DE ELETRÓNICOS)
-- Script Completo de Configuração e Migração do Supabase (PostgreSQL + RLS + Storage)
-- ==============================================================================

-- 1. ENUMS
DO $$ BEGIN
  CREATE TYPE "Perfil" AS ENUM ('ADMINISTRADOR', 'ATENDENTE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "TipoMovimentoStock" AS ENUM ('ENTRADA', 'SAIDA', 'AJUSTE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. TABELA DE UTILIZADORES
CREATE TABLE IF NOT EXISTS "Utilizador" (
  "id" SERIAL PRIMARY KEY,
  "nome" VARCHAR(255) NOT NULL,
  "email" VARCHAR(255) UNIQUE NOT NULL,
  "palavraPasse" VARCHAR(255) NOT NULL,
  "perfil" "Perfil" NOT NULL DEFAULT 'ATENDENTE',
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  "actualizadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. TABELA DE CATEGORIAS
CREATE TABLE IF NOT EXISTS "Categoria" (
  "id" SERIAL PRIMARY KEY,
  "nome" VARCHAR(255) UNIQUE NOT NULL,
  "descricao" TEXT,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  "actualizadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 4. TABELA DE PRODUTOS (COM METADADOS TÉCNICOS DE ELETRÓNICOS)
CREATE TABLE IF NOT EXISTS "Produto" (
  "id" SERIAL PRIMARY KEY,
  "codigo" VARCHAR(100) UNIQUE NOT NULL,
  "nome" VARCHAR(255) NOT NULL,
  "marca" VARCHAR(120),
  "modelo" VARCHAR(160),
  "especificacoes" TEXT,
  "garantiaMeses" INTEGER NOT NULL DEFAULT 12,
  "exigeSerieImei" BOOLEAN NOT NULL DEFAULT false,
  "descricao" TEXT,
  "imagemUrl" TEXT,
  "categoriaId" INTEGER NOT NULL REFERENCES "Categoria"("id") ON DELETE RESTRICT,
  "precoCompra" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "precoVenda" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "stockActual" INTEGER NOT NULL DEFAULT 0,
  "stockMinimo" INTEGER NOT NULL DEFAULT 0,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  "actualizadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Migração não-destrutiva caso a tabela Produto já exista de versão anterior
ALTER TABLE "Produto" ADD COLUMN IF NOT EXISTS "marca" VARCHAR(120);
ALTER TABLE "Produto" ADD COLUMN IF NOT EXISTS "modelo" VARCHAR(160);
ALTER TABLE "Produto" ADD COLUMN IF NOT EXISTS "especificacoes" TEXT;
ALTER TABLE "Produto" ADD COLUMN IF NOT EXISTS "garantiaMeses" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "Produto" ADD COLUMN IF NOT EXISTS "exigeSerieImei" BOOLEAN NOT NULL DEFAULT false;

-- 5. TABELA DE VENDAS (COM PAGAMENTO E DADOS DO CLIENTE PARA GARANTIA)
CREATE TABLE IF NOT EXISTS "Venda" (
  "id" SERIAL PRIMARY KEY,
  "utilizadorId" INTEGER NOT NULL REFERENCES "Utilizador"("id") ON DELETE RESTRICT,
  "total" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "metodoPagamento" VARCHAR(30) NOT NULL DEFAULT 'DINHEIRO',
  "valorRecebido" NUMERIC(12, 2),
  "troco" NUMERIC(12, 2),
  "referenciaPagamento" VARCHAR(160),
  "clienteNome" VARCHAR(255),
  "clienteContacto" VARCHAR(100),
  "clienteNuit" VARCHAR(60),
  "observacoes" TEXT,
  "clientMutationId" VARCHAR(120) UNIQUE,
  "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE "Venda" ADD COLUMN IF NOT EXISTS "metodoPagamento" VARCHAR(30) NOT NULL DEFAULT 'DINHEIRO';
ALTER TABLE "Venda" ADD COLUMN IF NOT EXISTS "valorRecebido" NUMERIC(12, 2);
ALTER TABLE "Venda" ADD COLUMN IF NOT EXISTS "troco" NUMERIC(12, 2);
ALTER TABLE "Venda" ADD COLUMN IF NOT EXISTS "referenciaPagamento" VARCHAR(160);
ALTER TABLE "Venda" ADD COLUMN IF NOT EXISTS "clienteNome" VARCHAR(255);
ALTER TABLE "Venda" ADD COLUMN IF NOT EXISTS "clienteContacto" VARCHAR(100);
ALTER TABLE "Venda" ADD COLUMN IF NOT EXISTS "clienteNuit" VARCHAR(60);
ALTER TABLE "Venda" ADD COLUMN IF NOT EXISTS "observacoes" TEXT;
ALTER TABLE "Venda" ADD COLUMN IF NOT EXISTS "clientMutationId" VARCHAR(120) UNIQUE;

-- 6. TABELA DE ITENS DE VENDA (COM Nº DE SÉRIE / IMEI E GARANTIA DO ARTIGO)
CREATE TABLE IF NOT EXISTS "ItemVenda" (
  "id" SERIAL PRIMARY KEY,
  "vendaId" INTEGER NOT NULL REFERENCES "Venda"("id") ON DELETE CASCADE,
  "produtoId" INTEGER NOT NULL REFERENCES "Produto"("id") ON DELETE RESTRICT,
  "quantidade" INTEGER NOT NULL,
  "precoUnitario" NUMERIC(12, 2) NOT NULL,
  "subtotal" NUMERIC(12, 2) NOT NULL,
  "numeroSerieImei" VARCHAR(255),
  "garantiaMeses" INTEGER NOT NULL DEFAULT 12,
  "notas" TEXT
);

ALTER TABLE "ItemVenda" ADD COLUMN IF NOT EXISTS "numeroSerieImei" VARCHAR(255);
ALTER TABLE "ItemVenda" ADD COLUMN IF NOT EXISTS "garantiaMeses" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "ItemVenda" ADD COLUMN IF NOT EXISTS "notas" TEXT;

-- 7. TABELA DE MOVIMENTOS DE STOCK (AUDITORIA DE ENTRADAS, VENDAS, AVARIAS E RMA)
CREATE TABLE IF NOT EXISTS "MovimentoStock" (
  "id" SERIAL PRIMARY KEY,
  "produtoId" INTEGER NOT NULL REFERENCES "Produto"("id") ON DELETE RESTRICT,
  "utilizadorId" INTEGER NOT NULL REFERENCES "Utilizador"("id") ON DELETE RESTRICT,
  "tipo" "TipoMovimentoStock" NOT NULL,
  "quantidade" INTEGER NOT NULL,
  "stockAnterior" INTEGER NOT NULL,
  "stockPosterior" INTEGER NOT NULL,
  "motivo" TEXT,
  "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 8. TABELA DE ORÇAMENTOS E RESERVAS DE EQUIPAMENTOS (PERSISTÊNCIA 100% POSTGRESQL)
CREATE TABLE IF NOT EXISTS "Reserva" (
  "id" VARCHAR(80) PRIMARY KEY,
  "numero" SERIAL,
  "referenciaReserva" VARCHAR(160),
  "nomeCliente" VARCHAR(255),
  "contactoCliente" VARCHAR(100),
  "utilizadorId" INTEGER NOT NULL REFERENCES "Utilizador"("id") ON DELETE RESTRICT,
  "utilizadorNome" VARCHAR(255) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'ABERTA',
  "itensJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "total" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "metodoPagamento" VARCHAR(30),
  "valorRecebido" NUMERIC(12, 2),
  "troco" NUMERIC(12, 2),
  "referenciaPagamento" VARCHAR(160),
  "vendaId" INTEGER REFERENCES "Venda"("id") ON DELETE SET NULL,
  "observacoes" TEXT,
  "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  "actualizadoEm" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  "finalizadoEm" TIMESTAMPTZ,
  "canceladoEm" TIMESTAMPTZ
);

-- 9. TABELA DE CONTAGENS CEGAS DE AUDITORIA (PERSISTÊNCIA 100% POSTGRESQL)
CREATE TABLE IF NOT EXISTS "ContagemCega" (
  "id" VARCHAR(80) PRIMARY KEY,
  "numero" SERIAL,
  "dataHora" TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  "utilizadorId" INTEGER NOT NULL REFERENCES "Utilizador"("id") ON DELETE RESTRICT,
  "utilizadorNome" VARCHAR(255) NOT NULL,
  "turno" VARCHAR(30) NOT NULL DEFAULT 'GERAL',
  "status" VARCHAR(30) NOT NULL DEFAULT 'SUBMETIDA',
  "observacoes" TEXT,
  "totalItensContados" INTEGER NOT NULL DEFAULT 0,
  "totalDivergencias" INTEGER NOT NULL DEFAULT 0,
  "impactoFinanceiroTotal" NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  "itensJson" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "homologadoEm" TIMESTAMPTZ,
  "homologadoPor" VARCHAR(255)
);

-- 10. ÍNDICES DE DESEMPENHO
CREATE INDEX IF NOT EXISTS "idx_produto_categoria" ON "Produto"("categoriaId");
CREATE INDEX IF NOT EXISTS "idx_produto_codigo" ON "Produto"("codigo");
CREATE INDEX IF NOT EXISTS "idx_venda_utilizador" ON "Venda"("utilizadorId");
CREATE INDEX IF NOT EXISTS "idx_venda_criado_em" ON "Venda"("criadoEm");
CREATE INDEX IF NOT EXISTS "idx_item_venda_venda" ON "ItemVenda"("vendaId");
CREATE INDEX IF NOT EXISTS "idx_item_venda_produto" ON "ItemVenda"("produtoId");
CREATE INDEX IF NOT EXISTS "idx_item_venda_imei" ON "ItemVenda"("numeroSerieImei");
CREATE INDEX IF NOT EXISTS "idx_movimento_produto" ON "MovimentoStock"("produtoId");
CREATE INDEX IF NOT EXISTS "idx_movimento_tipo" ON "MovimentoStock"("tipo");
CREATE INDEX IF NOT EXISTS "idx_movimento_criado_em" ON "MovimentoStock"("criadoEm");
CREATE INDEX IF NOT EXISTS "idx_reserva_status" ON "Reserva"("status");
CREATE INDEX IF NOT EXISTS "idx_contagem_status" ON "ContagemCega"("status");

-- 11. HABILITAR ROW LEVEL SECURITY (RLS) COM ACESSO RESTRITO AO BACKEND (SERVICE_ROLE)
ALTER TABLE "Utilizador" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Categoria" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Produto" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Venda" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ItemVenda" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MovimentoStock" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Reserva" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ContagemCega" ENABLE ROW LEVEL SECURITY;

-- Políticas seguras: apenas o backend autenticado via service_role pode operar nas tabelas
DROP POLICY IF EXISTS "Acesso service_role Utilizador" ON "Utilizador";
CREATE POLICY "Acesso service_role Utilizador" ON "Utilizador" FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso service_role Categoria" ON "Categoria";
CREATE POLICY "Acesso service_role Categoria" ON "Categoria" FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso service_role Produto" ON "Produto";
CREATE POLICY "Acesso service_role Produto" ON "Produto" FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso service_role Venda" ON "Venda";
CREATE POLICY "Acesso service_role Venda" ON "Venda" FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso service_role ItemVenda" ON "ItemVenda";
CREATE POLICY "Acesso service_role ItemVenda" ON "ItemVenda" FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso service_role MovimentoStock" ON "MovimentoStock";
CREATE POLICY "Acesso service_role MovimentoStock" ON "MovimentoStock" FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso service_role Reserva" ON "Reserva";
CREATE POLICY "Acesso service_role Reserva" ON "Reserva" FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso service_role ContagemCega" ON "ContagemCega";
CREATE POLICY "Acesso service_role ContagemCega" ON "ContagemCega" FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 12. DADOS INICIAIS (SEED) PARA LOJA DE ELETRÓNICOS
-- Credenciais iniciais de acesso (altere as palavras-passe após o primeiro login):
--   Administrador: admin@techstore.co.mz / Admin123!
--   Atendente:     atendente@techstore.co.mz / Atendente123!
INSERT INTO "Utilizador" ("nome", "email", "palavraPasse", "perfil", "activo")
VALUES 
  ('Administrador TechStore', 'admin@techstore.co.mz', '$2b$10$oOKTCXC9DO/xfnipMF9l1uYYWJbppOkHOoqrhNIOUUCNyQv2vpMhq', 'ADMINISTRADOR', true),
  ('Operador Balcão', 'atendente@techstore.co.mz', '$2b$10$XALzTycq6K4.QUuQ4q8LsOn30Ct6tsYVbQcDvdEFWvXebUDhuzc/K', 'ATENDENTE', true)
ON CONFLICT ("email") DO NOTHING;

INSERT INTO "Categoria" ("nome", "descricao")
VALUES 
  ('Smartphones & Tablets', 'Telemóveis Android, iPhones e Tablets com controlo de IMEI e garantia'),
  ('Computadores & Laptops', 'Portáteis, desktops, monitores e periféricos de informática'),
  ('Acessórios & Cabos', 'Carregadores Turbo, cabos USB-C/Lightning, capas e películas'),
  ('Áudio & Som', 'Auriculares Bluetooth, colunas JBL, microfones e headsets'),
  ('Energia & Redes', 'Powerbanks, routers Wi-Fi, UPS e extensões elétricas')
ON CONFLICT ("nome") DO NOTHING;
