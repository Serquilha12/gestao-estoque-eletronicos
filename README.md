# TechStore MZ — Sistema de Gestão de Estoque, POS, Leitor QR/EAN & Garantias para Loja de Eletrónicos

Sistema web completo de **Ponto de Venda (POS), Gestão de Inventário, Rastreio de Número de Série / IMEI, Certificados de Garantia com QR Code e Modo Offline-First** para lojas de eletrónicos e informática em Moçambique.

## Funcionalidades Principais

1. **Leitor Universal de QR Code & Código de Barras pelo Celular (`QrBarcodeScannerModal`)**:
   - Leitura em tempo real pela câmara traseira/frontal do smartphone ou tablet (`BarcodeDetector` nativo para `qr_code`, `ean_13`, `ean_8`, `code_128`, `code_39`, `upc_a`, `itf`) + compatibilidade com leitores USB de balcão.
   - Feedback sonoro ("Bip" via Web Audio API) e vibração tátil, com suporte a **Modo Bipagem Contínua**.
   - Integrado em **todos os fluxos**:
     - **PDV (Vendas)**: Bipar etiqueta QR ou código de barras EAN do produto para adicionar ao carrinho + bipar código de barras do **IMEI / Número de Série** na embalagem.
     - **Verificador de Garantia**: Bipar o QR Code impresso no recibo do cliente (`TECHSTORE:GARANTIA:#ID`) ou pesquisar por IMEI/Contacto para validar a cobertura e os dias restantes de garantia.
     - **Cadastro e Movimentação de Stock**: Bipar código de barras/QR da caixa ao cadastrar novo equipamento ou lançar entrada/baixa de stock.
     - **Contagem Cega de Inventário**: Bipar produtos na vitrine/prateleira (`+1` automático por leitura).
2. **Gerador e Impressão de Etiquetas QR Code (`ProductQrLabelModal`)**:
   - Gera etiquetas em SVG vetorial ISO/IEC 18004 escaneáveis por qualquer telemóvel (`TECHSTORE:SKU:<codigo>`), com marca/modelo, prazo de garantia e preço em Meticais (`MT`).
3. **Controlo Híbrido de Equipamentos & Termo de Garantia**:
   - Suporte a metadados técnicos nos produtos: `Marca`, `Modelo`, `Especificações Técnicas`, `Prazo de Garantia (meses)` e flag `Exige Número de Série / IMEI na Venda`.
   - Emissão de **Recibo & Certificado de Garantia** com dados opcionais do cliente (`Nome`, `Telefone/WhatsApp`, `NUIT`), discriminação do IMEI/Nº de Série e QR Code verificador no rodapé.
4. **Orçamentos & Reservas de Equipamentos + Avarias / RMA**:
   - Bloqueio imediato de stock para reservas/cotações de clientes com posterior liquidação em venda oficial ou cancelamento com estorno automático ao stock.
   - Registo de Avarias Técnicas / Defeito de Fábrica (DOA) / Trocas em Garantia (RMA) com identificação de IMEI.
5. **Modo Offline-First com IndexedDB e Sincronização Automática (`src/lib/offline-db.ts`)**:
   - Cache completo do catálogo de produtos e categorias em **IndexedDB**.
   - Fila persistente de operações offline (`CREATE_SALE`, `CREATE_RESERVA`, `RECORD_AVARIA`, `SUBMIT_BLIND_COUNT`) com atualização otimista do stock local e sincronização automática em background assim que a internet regressa.
6. **Inteligência Financeira & Fecho de Caixa (Moçambique)**:
   - Moeda em Meticais (`MT`), fuso horário `Africa/Maputo (UTC+2)`, fecho de caixa discriminado por `DINHEIRO`, `MPESA`, `EMOLA`, `CARTAO` e `OUTRO`, cálculo de CMV, Lucro Bruto e Capital Imobilizado.

## Como Executar

1. Configure as variáveis de ambiente copiando `.env.example` para `.env.local` e execute o script SQL [`docs/supabase_setup.sql`](docs/supabase_setup.sql) no Supabase PostgreSQL.
2. Instale as dependências e inicie o servidor de desenvolvimento:

```bash
npm install
npm run dev
```
