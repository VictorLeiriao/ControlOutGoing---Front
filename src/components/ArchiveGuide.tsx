export default function ArchiveGuide(){
 return <section className="card p-4 space-y-3" aria-labelledby="archive-guide-title">
  <h2 id="archive-guide-title" className="font-semibold">Arquivos protegidos da sua conta</h2>
  <p className="text-sm text-slate-700">Cada arquivo abaixo é separado, usa uma senha escolhida por você e só pode ser restaurado na mesma conta. Salve os arquivos e as senhas em lugares separados.</p>
  <ol className="list-decimal pl-5 text-sm text-slate-700 space-y-1">
   <li>Sincronize este aparelho e confira as pendências antes de exportar.</li>
   <li>Exporte as partes desejadas e salve os arquivos no seu dispositivo.</li>
   <li>Na restauração, confira a prévia. Dados existentes não são substituídos automaticamente.</li>
  </ol>
  <p className="text-sm text-amber-900">Estas cópias cobrem o diário pessoal sincronizado, as fotos de saúde atuais sincronizadas e os nomes das categorias de gastos. Não formam uma cópia completa da conta: lançamentos financeiros, vínculos entre categorias e lançamentos, espaços familiares, versões antigas de fotos e alterações pendentes precisam de outros mecanismos de cópia.</p>
 </section>
}
