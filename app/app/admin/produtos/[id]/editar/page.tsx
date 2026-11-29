import { redirect } from 'next/navigation';
import { requireRole } from '@/src/lib/auth';
import { getCategories, getProductById } from '@/src/lib/catalog';
import Link from 'next/link';
import { Card, CardContent } from '@/src/components/ui/card';
import { Button } from '@/src/components/ui/button';
import { FormField, Input, Select, Textarea } from '@/src/components/ui/input';
import { ArrowLeftIcon } from '@/src/components/ui/icons';
import { CodeScannerInput } from '@/src/components/admin/code-scanner-input';
import { ProductQrLabelTrigger } from '@/src/components/admin/product-qr-label-trigger';

export default async function EditarProdutoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole('ADMINISTRADOR', '/login');
  const { id } = await params;
  const produtoId = Number(id);
  const [produto, categorias] = await Promise.all([
    getProductById(produtoId),
    getCategories(),
  ]);

  if (!produto) redirect('/app/admin/produtos');

  return (
    <main className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/app/admin/produtos"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition mb-2"
          >
            <ArrowLeftIcon size={14} />
            <span>Voltar ao Catálogo</span>
          </Link>
          <h1 className="text-2xl font-black text-slate-900">Editar Equipamento</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            [{produto.codigo}] {produto.nome}
          </p>
        </div>

        <ProductQrLabelTrigger
          product={{
            id: produto.id,
            codigo: produto.codigo,
            nome: produto.nome,
            marca: produto.marca,
            modelo: produto.modelo,
            garantiaMeses: produto.garantiaMeses,
            precoVenda: produto.precoVenda,
          }}
        />
      </div>

      <Card>
        <CardContent className="p-6">
          <form action="/api/admin/produtos" method="POST" className="grid gap-5 sm:grid-cols-2">
            <input type="hidden" name="id" value={produto.id} />

            <FormField label="Código SKU / EAN-13 / QR Code" id="codigo" required>
              <CodeScannerInput
                id="codigo"
                name="codigo"
                defaultValue={produto.codigo}
                required
              />
            </FormField>

            <FormField label="Nome Comercial do Equipamento" id="nome" required>
              <Input id="nome" name="nome" defaultValue={produto.nome} required />
            </FormField>

            <FormField label="Marca / Fabricante" id="marca">
              <Input
                id="marca"
                name="marca"
                defaultValue={produto.marca ?? ''}
                placeholder="Ex: Samsung, Apple, Xiaomi, HP..."
              />
            </FormField>

            <FormField label="Modelo / Part Number" id="modelo">
              <Input
                id="modelo"
                name="modelo"
                defaultValue={produto.modelo ?? ''}
                placeholder="Ex: Galaxy A55 5G / A3102..."
              />
            </FormField>

            <FormField
              label="Especificações Técnicas"
              id="especificacoes"
              className="sm:col-span-2"
            >
              <Input
                id="especificacoes"
                name="especificacoes"
                defaultValue={produto.especificacoes ?? ''}
                placeholder="Ex: 8GB RAM • 256GB SSD • Dual SIM"
              />
            </FormField>

            <FormField label="Categoria" id="categoriaId" required>
              <Select
                id="categoriaId"
                name="categoriaId"
                defaultValue={String(produto.categoriaId)}
                required
              >
                {categorias.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.nome}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Prazo de Garantia ao Cliente" id="garantiaMeses" required>
              <Select
                id="garantiaMeses"
                name="garantiaMeses"
                defaultValue={String(produto.garantiaMeses ?? 12)}
              >
                <option value="0">Sem Garantia (0 meses)</option>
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
                defaultChecked={Boolean(produto.exigeSerieImei)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <div>
                <label
                  htmlFor="exigeSerieImei"
                  className="text-xs font-extrabold text-slate-900 cursor-pointer"
                >
                  Exigir Número de Série / IMEI no ato da Venda (Equipamento Serializado)
                </label>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Quando ativo, o PDV solicita a leitura ou digitação do IMEI / Nº de Série antes de emitir o Certificado de Garantia.
                </p>
              </div>
            </div>

            <FormField label="Preço de Compra (MT)" id="precoCompra" required>
              <Input
                id="precoCompra"
                name="precoCompra"
                type="number"
                min="0"
                step="0.01"
                defaultValue={String(produto.precoCompra)}
                required
              />
            </FormField>

            <FormField label="Preço de Venda (MT)" id="precoVenda" required>
              <Input
                id="precoVenda"
                name="precoVenda"
                type="number"
                min="0"
                step="0.01"
                defaultValue={String(produto.precoVenda)}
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
                defaultValue={String(produto.stockMinimo)}
                required
              />
            </FormField>

            <FormField label="Estado" id="activo" required>
              <Select id="activo" name="activo" defaultValue={String(produto.activo)}>
                <option value="true">Activo</option>
                <option value="false">Inactivo</option>
              </Select>
            </FormField>

            <FormField label="Observações Adicionais" id="descricao" className="sm:col-span-2">
              <Textarea
                id="descricao"
                name="descricao"
                rows={2}
                defaultValue={produto.descricao ?? ''}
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
                Guardar Alterações
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
