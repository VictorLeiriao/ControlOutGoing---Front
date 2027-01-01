import React, { useState, useEffect, useRef } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import apiService, { InvestmentType } from '../services/ApiService';

const InvestmentTypes: React.FC = () => {
  const [types, setTypes] = useState<InvestmentType[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState({ id: 0, description: '', value: 0 });
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const descriptionInput = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (isModalOpen) descriptionInput.current?.focus();
  }, [isModalOpen]);
  const closeModal = () => {
    setIsModalOpen(false);
    requestAnimationFrame(() => opener.current?.focus());
  };

  const load = async () => { try{const res = await apiService.getInvestmentTypes(); setTypes(res.value);setError('')}catch{setError('Não foi possível carregar os tipos de investimento.')} };
  useEffect(() => { void load(); }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);setError('');
    try{
      if (form.id > 0) await apiService.updateInvestmentType(form.id, form);
      else await apiService.createInvestmentType(form);
      closeModal(); setForm({ id: 0, description: '', value: 0 }); await load();
    }catch{setError('Não foi possível salvar o tipo de investimento. Tente novamente.')}
    finally{setBusy(false)}
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Tipos de Investimento</h1>
        <button onClick={e => { opener.current = e.currentTarget; setForm({id:0,description:'',value:0}); setIsModalOpen(true) }} className="btn btn-primary flex items-center gap-2"><Plus size={18}/> Novo</button>
      </div>
      {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
      <div className="card shadow-sm overflow-hidden">
        <table className="w-full text-left">
          <caption className="sr-only">Tipos de investimento cadastrados</caption>
          <thead className="bg-gray-50 border-b">
            <tr><th className="p-4">Descrição</th><th className="p-4">Meta</th><th className="p-4 text-right">Ações</th></tr>
          </thead>
          <tbody>
            {types.map(t => (
              <tr key={t.id} className="border-b hover:bg-gray-50">
                <td data-label="Descrição" className="p-4 font-medium">{t.description}</td>
                <td data-label="Meta" className="p-4">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(t.value)}</td>
                <td data-label="Ações" className="p-4 text-right">
                  <button type="button" aria-label={'Editar '+t.description} className="text-blue-600 mr-2" onClick={e => { opener.current = e.currentTarget; setForm(t); setIsModalOpen(true); }}><Pencil size={18}/></button>
                  <button type="button" aria-label={'Excluir '+t.description} disabled={busy} className="text-red-600" onClick={async () => { if(confirm('Excluir '+t.description+'?')) { setBusy(true);try{await apiService.deleteInvestmentType(t.id);await load()}catch{setError('Não foi possível excluir o tipo de investimento.')}finally{setBusy(false)} } }}><Trash2 size={18}/></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!types.length&&<p className="p-4 text-sm text-slate-600">Nenhum tipo de investimento cadastrado.</p>}
      </div>
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="investment-type-title" onKeyDown={e => {
          if (e.key === 'Escape' && !busy) { e.preventDefault(); closeModal(); return }
          if (e.key !== 'Tab') return
          const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input,button:not(:disabled)'))
          const index = controls.indexOf(document.activeElement as HTMLElement)
          if (e.shiftKey && index === 0) { e.preventDefault(); controls[controls.length-1]?.focus() }
          else if (!e.shiftKey && index === controls.length-1) { e.preventDefault(); controls[0]?.focus() }
        }}>
          <form onSubmit={handleSave} className="bg-white p-6 rounded-2xl w-full max-w-md space-y-4 shadow-xl">
            <h2 id="investment-type-title" className="text-xl font-bold">{form.id > 0 ? 'Editar' : 'Novo'} Tipo</h2>
            <label className="block">Descrição<input ref={descriptionInput} className="input w-full" value={form.description} onChange={e => setForm({...form, description: e.target.value})} required maxLength={120}/></label>
            <label className="block">Valor da meta (R$)<input className="input w-full" type="number" min="0" step="0.01" value={form.value} onChange={e => setForm({...form, value: Number(e.target.value)})} required /></label>
            <div className="flex justify-end gap-2 pt-4">
              <button type="button" onClick={closeModal} className="px-4 py-2 text-gray-500">Cancelar</button>
              <button className="btn btn-primary px-6 py-2" disabled={busy}>{busy?'Salvando…':'Salvar'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default InvestmentTypes;
