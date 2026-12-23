import QueuePanel from '../components/QueuePanel'
import { queueChange } from '../services/expenseQueue'
import React, { useState, useEffect, useCallback } from 'react';
import { Edit, Trash2 } from 'lucide-react';
import apiService, { ApiError, InvestmentType } from '../services/ApiService';

interface InvestmentEntry {
  idInvestmentType: number;
  id: number;
  description: string;
  value: number;
  date: string;
  investmentType: string;
}

const Investments: React.FC = () => {
  const [editing, setEditing] = useState<InvestmentEntry | undefined>()
  const [form, setForm] = useState({ id: 0, description: '', value: '', date: '', investmentType: '' });
  const [investments, setInvestments] = useState<InvestmentEntry[]>([]);
  const [types, setTypes] = useState<InvestmentType[]>([]);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchData = useCallback(async () => {
    setIsLoading(true); setError('');
    try {
      const typeResp = await apiService.getInvestmentTypes()
      setTypes(typeResp.value)
      const invResp = await apiService.getInvestments()

      const mapped = invResp.value.map(i => ({
        id: i.id,
        idInvestmentType:i.idInvestimentType,
        description: i.description,
        value: i.value,
        date: i.date,
        investmentType: typeResp.value.find(t => t.id === i.idInvestimentType)?.description || 'Outros'
      }));
      setInvestments(mapped);
    } catch (err) { setInvestments([]); setError((err as ApiError).message || 'Erro ao carregar dados.'); }
    finally { setIsLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleDelete = async (entry: InvestmentEntry) => {
    if (!window.confirm('Tem certeza que deseja EXCLUIR este investimento?')) return;
    setError(''); setSuccess('');
    try {
      await queueChange({kind:'investment', action:'delete',id:entry.id, original:entry, data:entry},entry.investmentType)
      setSuccess('Exclusão registrada no aparelho.')
      if (editing?.id === entry.id) {
        setEditing(undefined)
        setForm({id:0,description:'',value:'',date:'',investmentType:''})
      }
    } catch (err) { setError((err as ApiError).message || 'Erro ao excluir.'); }
  };

  const handleEdit = (item: InvestmentEntry) => {
    setEditing(item)
    const typeId = types.find(t => t.description === item.investmentType)?.description || '';
    setForm({
      id: item.id,
      description: item.description,
      value: item.value.toString(),
      date: item.date.split('T')[0],
      investmentType: typeId
    });
    document.querySelector('main form')?.scrollIntoView({block:'center'});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(''); setSuccess('');
    try {
      const typeId = types.find(t => t.description === form.investmentType)?.id;
      if (!typeId) throw { message: 'Selecione um tipo de investimento.' };

      const payload = {
        description: form.description,
        value: parseFloat(form.value),
        date: new Date(form.date).toISOString(),
        idInvestmentType: typeId
      };

      await queueChange({kind:'investment',action:form.id ? 'update':'create',id:form.id,original:form.id ? editing : undefined,data:payload},form.investmentType)
      setSuccess('Investimento salvo no aparelho.')
      setEditing(undefined)
      setForm({ id: 0, description: '', value: '', date: '', investmentType: '' });
    } catch (err) { setError((err as ApiError).message || 'Erro ao salvar.'); }
    finally { setIsLoading(false) }
  };

  return (
    <div className="space-y-4 sm:space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Lançamento de Investimentos</h1>
        <p className="text-gray-600">Registre suas aplicações financeiras</p>
      </div>

      {error && <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 flex justify-between"><span>{error}</span><button onClick={() => setError('')}>×</button></div>}
      {success && <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-green-700 flex justify-between"><span>{success}</span><button onClick={() => setSuccess('')}>×</button></div>}

      <div className="card p-6">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <input type="text" className="input" placeholder="Descrição" value={form.description} onChange={e => setForm({...form, description: e.target.value})} required />
          <input type="number" min="0.01" inputMode="decimal" step="0.01" className="input" placeholder="Valor" value={form.value} onChange={e => setForm({...form, value: e.target.value})} required />
          <input type="date" aria-label="Data" className="input" value={form.date} onChange={e => setForm({...form, date: e.target.value})} required />
          <select className="input" value={form.investmentType} onChange={e => setForm({...form, investmentType: e.target.value})} required>
            <option value="">Tipo de Investimento</option>
            {types.map(t => <option key={t.id} value={t.description}>{t.description}</option>)}
          </select>
          <div className="lg:col-span-4 flex gap-2">
             <button disabled={isLoading} type="submit" className="btn btn-primary flex-1 py-2">{form.id > 0 ? 'Atualizar' : 'Lançar'} Investimento</button>
             {form.id > 0 && <button type="button" onClick={() => setForm({id: 0, description: '', value: '', date: '', investmentType: ''})} className="btn bg-gray-200 text-gray-700 px-6">Cancelar</button>}
          </div>
        </form>
      </div>

      <QueuePanel kind="investment" refresh={fetchData} />
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50 text-xs font-medium text-gray-500 uppercase">
            <tr><th className="px-6 py-3 text-left">Descrição</th><th className="px-6 py-3 text-left">Valor</th><th className="px-6 py-3 text-left">Data</th><th className="px-6 py-3 text-left">Tipo</th><th className="px-6 py-3 text-left">Ações</th></tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {investments.map(i => (
              <tr key={i.id} className="hover:bg-gray-50">
                <td data-label="Descrição" className="px-6 py-4 text-sm text-gray-900">{i.description}</td>
                <td data-label="Valor" className="px-6 py-4 text-sm text-blue-600 font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(i.value)}</td>
                <td data-label="Data" className="px-6 py-4 text-sm text-gray-500">{i.date.slice(0, 10).split('-').reverse().join('/')}</td>
                <td data-label="Tipo" className="px-6 py-4 text-sm text-gray-500">{i.investmentType}</td>
                <td data-label="Ações" className="px-6 py-4 text-sm font-medium flex gap-3">
                  <button aria-label="Editar" onClick={() => handleEdit(i)} className="text-blue-600"><Edit className="h-4 w-4" /></button>
                  <button aria-label="Excluir" onClick={() => handleDelete(i)} className="text-red-600"><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Investments;