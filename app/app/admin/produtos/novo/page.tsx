import { requireRole } from '@/src/lib/auth';
import { getCategories } from '@/src/lib/catalog';
import Link from 'next/link';
import { Card, CardContent } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { FormField, Input, Select, Textarea } from '@/src/components/ui/input';
import { ArrowLeftIcon } from '@/src/components/ui/icons';
import { CodeScannerInput } from '@/src/components/admin/code-scanner-input';

export default async function NovoProdutoPage() {
  await requireRole('ADMINISTRADOR', '/login');
  const categorias = await getCategories({ activo: true });

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href="/app/admin/produtos"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition mb-2"
          >
            <ArrowLeftIcon size={14} />
            <span>Voltar ao Catálogo</span>
          </Link>
          <h1 className="text-2xl font-black text-slate-900">
            Cadastrar Novo Equipamento / Artigo
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Leia o código de barras EAN/QR da caixa ou defina um SKU interno, prazo de garantia e exigência de IMEI.
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="p-6">
          <form action="/api/admin/produtos" method="POST" className="grid gap-5 sm:grid-cols-2">
            <FormField label="Código SKU / EAN-13 / QR Code" id="codigo" required>
              <CodeScannerInput
                id="codigo"
                name="codigo"
                required
                placeholder="Ex: 6941059684521 ou IPH15-128"
              />
            </FormField>

            <FormField label="Nome Comercial do Equipamento" id="nome" required>
              <Input
                id="nome"
                name="nome"
                required
                placeholder="Ex: Smartphone Redmi Note 13 256GB"
              />
            </FormField>

            <FormField label="Marca / Fabricante" id="marca">
              <Input
                id="marca"
                name="marca"
                placeholder="Ex: Samsung, Apple, Xiaomi, HP, JBL..."
              />
            </FormField>

            <FormField label="Modelo / Part Number" id="modelo">
              <Input
                id="modelo"
                name="modelo"
                placeholder="Ex: SM-A556E / A3102 / ProBook 450 G10"
              />
            </FormField>

            <FormField
              label="Especificações Técnicas (RAM, Armazenamento, Voltagem, Cor)"
              id="especificacoes"
              className="sm:col-span-2"
            >
              <Input
                id="especificacoes"
                name="especificacoes"
                placeholder="Ex: 8GB RAM • 256GB ROM • Dual SIM 5G • Preto Matte"
              />
            </FormField>

            <FormField label="Categoria" id="categoriaId" required>
              <Select id="categoriaId" name="categoriaId" required defaultValue="">
                <option value="" disabled>
                  Seleccione uma categoria...
                </option>
                {categorias.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.nome}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Prazo de Garantia ao Cliente" id="garantiaMeses" required>
              <Select id="garantiaMeses" name="garantiaMeses" defaultValue="12">
                <option value="0">Sem Garantia (Consumível / Cabo)</option>
                <option value="1">1 Mês (30 Dias)</option>
                <option value="3">3 Meses (90 Dias)</option>
                <option value="6">6 Meses (Semestral)</option>
                <option value="12">12 Meses (1 Ano Oficial)</option>
                <option value="24">24 Meses (2 Anos)</option>
              </Select>
            </FormField>

            <div className="sm:col-span-2 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 flex items-start gap-3">
              <input
                id="exigeSerieImei"
                name="exigeSerieImei"
                type="checkbox"
                value="true"
                className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <div>
                <label htmlFor="exigeSerieImei" className="text-xs font-extrabold text-slate-900 cursor-pointer">
                  Exigir Número de Série / IMEI no ato da Venda (Equipamento Serializado)
                </label>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Ative para telemóveis, portáteis, tablets ou consolas. O PDV abrirá automaticamente o leitor de IMEI/Número de Série para imprimir no Certificado de Garantia.
                </p>
              </div>
            </div>

            <FormField label="Preço de Custo / Compra (MT)" id="precoCompra" required>
              <Input
                id="precoCompra"
                name="precoCompra"
                type="number"
                min="0"
                step="0.01"
                required
                placeholder="0.00"
              />
            </FormField>

            <FormField label="Preço de Venda ao Público (MT)" id="precoVenda" required>
              <Input
                id="precoVenda"
                name="precoVenda"
                type="number"
                min="0"
                step="0.01"
                required
                placeholder="0.00"
              />
            </FormField>

            <FormField label="Stock Físico Inicial" id="stockActual" required>
              <Input
                id="stockActual"
                name="stockActual"
                type="number"
                min="0"
                step="1"
                defaultValue="0"
                required
              />
            </FormField>

            <FormField label="Stock Mínimo de Alerta" id="stockMinimo" required>
              <Input
                id="stockMinimo"
                name="stockMinimo"
                type="number"
                min="0"
                step="1"
                defaultValue="3"
                required
              />
            </FormField>

            <FormField label="Observações Adicionais (Opcional)" id="descricao" className="sm:col-span-2">
              <Textarea
                id="descricao"
                name="descricao"
                rows={2}
                placeholder="Conteúdo da embalagem, fornecedor ou notas internas..."
              />
            </FormField>

            <div className="sm:col-span-2 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <Link
                href="/app/admin/produtos"
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                Cancelar
              </Link>
              <Button type="submit" variant="primary" size="md">
                Guardar Equipamento
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
