import {methods,invoice,planFor,Plan,dueOn} from '../services/planning'
import {pretty,read} from '../services/pocket'
import {Link} from 'react-router-dom'
import QueuePanel from '../components/QueuePanel'
import ExpenseQuality from '../components/ExpenseQuality'
import { queueChange } from '../services/expenseQueue'
import { isReachable } from '../services/localData'
import { Schedule, ScheduleBadge, SchedulePicker } from '../components/Schedule';
import React, { useState, useEffect, useCallback } from 'react';
import { Copy, Edit, Trash2 } from 'lucide-react';
import apiService, { ApiError } from '../services/ApiService';

import { catalog, enqueue, refreshCatalog, session, Catalog } from '../services/expenseQueue';

interface ExpenseEntry {
  paymentMethod?:string|null
  dueDate?:string|null
  idCategory: number;
  idDebited: number;
  idSubCategory?: number | null;
  isRecurring?: boolean;
  startDate?: string;
  installmentCount?: number;
  installmentNumber?: number;
  id: number;
  description: string;
  value: number;
  date: string;
  category: string;
  debited: string; // Exibição amigável do nome da conta
}

const Expenses: React.FC = () => {
  const [schedule, setSchedule] = useState<Schedule>('once');
  const [form, setForm] = useState({ description: '', value: '', date: '', category: '', debited: '' });
  const [method,choose]=useState('')
  const [deadline,setDeadline]=useState('')
  const card=method==='card'&&form.date&&planFor(read<Plan>('financePlan'),form.date.slice(0,7)).cards.find(c=>c.id===+form.debited)
  const dueDate=deadline||(card?invoice(form.date,card).due:form.date)
  const [count, setCount] = useState('2');
  const installments = schedule === 'installments' ? Number(count) : 1;
  const cents = Math.round(Number(form.value) * 100);
  const money = (amount: number) => (amount / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const owner = session()?.owner ?? '';
  const [categories, setCategories] = useState<Catalog['categories']>([]);
  const [debitedSources, setDebitedSources] = useState<Catalog['accounts']>([]);
  const [prepared, setPrepared] = useState(false);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    void navigator.serviceWorker.ready.then(() => setPrepared(true))
  }, [])
  const [editing, setEditing] = useState<ExpenseEntry | null>(null);
  const [online, setOnline] = useState(isReachable);
  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());

  const months = [{ value: 1, label: 'Janeiro' }, { value: 2, label: 'Fevereiro' }, { value: 3, label: 'Março' }, { value: 4, label: 'Abril' }, { value: 5, label: 'Maio' }, { value: 6, label: 'Junho' }, { value: 7, label: 'Julho' }, { value: 8, label: 'Agosto' }, { value: 9, label: 'Setembro' }, { value: 10, label: 'Outubro' }, { value: 11, label: 'Novembro' }, { value: 12, label: 'Dezembro' }];
  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i);

  const [revision, setRevision] = useState(0)
  const fetchData = useCallback(() => setRevision(r => r + 1), [])
  useEffect(() => {
    const refresh = () => { setOnline(isReachable()); fetchData() }
    window.addEventListener('api-connectivity', refresh)
    window.addEventListener('refresh-ledger', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    window.addEventListener('expenses-synced', refresh)
    return () => {
      window.removeEventListener('api-connectivity', refresh)
      window.removeEventListener('refresh-ledger', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      window.removeEventListener('expenses-synced', refresh)
    }
  }, [fetchData])

  useEffect(() => {
    let active = true
    const apply = (data?: Catalog) => {
      if (active && data) {
        setCategories(data.categories)
        setDebitedSources(data.accounts)
      }
    }
    setExpenses([])
    const load = async () => {
      if (!owner) throw new Error('Entre novamente para preparar o modo offline.')
      const saved = await catalog(owner)
      apply(saved)
      if (!navigator.onLine || session()?.expired) {
        if (!saved) throw new Error('Conecte-se e entre uma vez para carregar as categorias e contas.')
      }
      const data = isReachable() && !session()?.expired ? await refreshCatalog(owner) : saved
      if (!data || !active) return
      apply(data)
      const date = selectedYear + '-' + String(selectedMonth).padStart(2, '0') + '-01'
      const results = await apiService.getExpenses(date)
      if (active) setExpenses(results.value.map(e => ({
        ...e,
        category: data.categories.find(c => c.id === e.idCategory)?.name || 'Outros',
        debited: data.accounts.find(d => d.id === e.idDebited)?.name || 'N/A'
      })))
    }
    setError('')
    load().catch(e => { if (active && e.status !== 404) setError(e.message || 'Não foi possível atualizar os gastos.') })
    return () => { active = false }
  }, [owner, selectedMonth, selectedYear, revision])

  const reset = () => {
    choose(''); setDeadline('')
    setEditing(null)
    setSchedule('once')
    setCount('2')
    setForm({ description: '', value: '', date: '', category: '', debited: '' })
  }
  const duplicate = (entry:ExpenseEntry) => {
    choose(entry.paymentMethod||'');setDeadline('')
    setEditing(null)
    setSchedule('once')
    setCount('2')
    setForm({description:entry.description,value:String(entry.value),date:new Date().toLocaleDateString('sv-SE'),
      category:String(entry.idCategory),debited:String(entry.idDebited)})
    setError('')
    setSuccess('Cópia preparada como gasto único para hoje. Revise antes de lançar.')
    document.querySelector('main form')?.scrollIntoView({block:'center'})
  }
  const editEntry = (entry: ExpenseEntry) => {
    choose(entry.paymentMethod||'');setDeadline(entry.dueDate?.slice(0,10)||'')
    setEditing(entry)
    setSchedule(entry.isRecurring ? 'monthly' : 'once')
    setForm({ description: entry.description, value: String(entry.value),
      date: (entry.startDate || entry.date).slice(0,10),
      category: String(entry.idCategory), debited: String(entry.idDebited) })
    document.querySelector('main form')?.scrollIntoView({block:'center'})
  }
  const handleDelete = async (entry: ExpenseEntry) => {
    const {id, isRecurring, installmentCount} = entry
    if (!window.confirm(isRecurring ? 'Excluir toda a série mensal, inclusive os meses anteriores?' :
      (installmentCount ?? 1) > 1 ? 'Excluir apenas esta parcela?' : 'Tem certeza que deseja EXCLUIR este gasto?')) return; // Confirmação obrigatória
    setError(''); setSuccess('');
    try {
      await queueChange({ kind:'expense', action:'delete', id, data:entry, original:entry }, entry.category)
      if (editing?.id === id) reset()
      setSuccess('Exclusão registrada no aparelho.')
    } catch (err) { setError((err as ApiError).message || 'Erro ao excluir.'); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess('');
    try {
      const category = categories.find(c => String(c.id) === form.category);
      const account = debitedSources.find(d => String(d.id) === form.debited);

      if (!category || !account) return setError('Selecione categoria e conta de débito.');

      if (!method || !dueDate || dueDate<form.date) return setError('Informe a forma de pagamento e o vencimento a partir da data do gasto.')
      if (cents < installments) return setError('Cada parcela precisa ter pelo menos um centavo.');
      setIsLoading(true);
      if (editing?.isRecurring && !confirm('Alterar toda a série mensal, inclusive meses anteriores?')) return
      const data = {
        paymentMethod:method, dueDate,
        isRecurring: schedule === 'monthly',
        installmentCount: installments,
        description: form.description,
        value: parseFloat(form.value),
        date: new Date(form.date).toISOString(),
        idCategory: category.id,
        idDebited: account.id, // Envia idDebited no POST
        idSubCategory: null
      }
      if (editing) {
        await queueChange({kind:'expense',action:'update',id:editing.id, original:editing, data},category.name)
      } else await enqueue({owner,category:category.name,account:account.name,data})
      setEditing(null)
      choose('');setDeadline('')
      setSuccess('Gasto salvo neste aparelho.');
      setSchedule('once');
      setCount('2');
      setSelectedYear(Number(form.date.slice(0,4)));
      setSelectedMonth(Number(form.date.slice(5,7)));
      setForm({ description: '', value: '', date: '', category: '', debited: '' });
    } catch (e) { setError(e instanceof Error ? e.message : 'Gasto não salvo. Confira a sessão e o espaço disponível.'); }
    finally { setIsLoading(false); }
  };

  return (
    <div className="space-y-4 sm:space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Gastos</h1>
        <p className="text-gray-600">Gerencie suas despesas</p>
        {online && categories.length > 0 && debitedSources.length > 0 &&
          <p className="text-xs mt-2 text-gray-600">
            {prepared ? 'Pronto para lançar gastos sem internet.' : 'Para lançar sem internet, mantenha esta página aberta.'}
          </p>}
      </div>

      {error && <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 flex justify-between"><span>{error}</span><button aria-label="Fechar erro" onClick={() => setError('')}>×</button></div>}
      {success && <div role="status" className="p-4 bg-green-50 border border-green-200 rounded-lg text-green-700 flex justify-between"><span>{success}</span><button aria-label="Fechar confirmação" onClick={() => setSuccess('')}>×</button></div>}

      <div className="card p-4 flex gap-4 justify-center">
        <select className="input w-auto" aria-label="Mês" value={selectedMonth} onChange={e => setSelectedMonth(Number(e.target.value))}>{months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
        <select className="input w-auto" aria-label="Ano" value={selectedYear} onChange={e => setSelectedYear(Number(e.target.value))}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
      </div>

      <div className="card p-6">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {editing ? <p className="col-span-full font-semibold">Editar gasto <ScheduleBadge entry={editing} /></p> :
            <SchedulePicker value={schedule} onChange={setSchedule} expense />}
          {schedule === 'installments' && <div className="col-span-full flex flex-wrap items-center gap-3 bg-gray-50 rounded-lg p-3 text-sm text-gray-700">
            <label className="flex items-center gap-2 font-medium">Parcelas
              <input className="input w-24" type="number" min="2" max="600" required value={count} onChange={e => setCount(e.target.value)} />
            </label>
            <span aria-live="polite">Informe o valor total e a data da primeira parcela.
              {Number.isInteger(installments) && installments >= 2 && installments <= 600 && cents >= installments &&
                <strong className="block">{cents % installments === 0
                  ? installments + ' × ' + money(cents / installments)
                  : (cents % installments) + ' × ' + money(Math.ceil(cents / installments)) + ' + ' +
                    (installments - cents % installments) + ' × ' + money(Math.floor(cents / installments))}</strong>}
            </span>
          </div>}
          <input type="text" className="input" aria-label="Descrição do gasto" pattern=".*\S.*" placeholder="Descrição" value={form.description} onChange={e => setForm({...form, description: e.target.value})} required />
          <input type="number" min="0.01" inputMode="decimal" step="0.01" className="input" aria-label={schedule === 'installments' ? 'Valor total do gasto em reais' : 'Valor do gasto em reais'} placeholder={schedule === 'installments' ? 'Valor total (R$)' : 'Valor (R$)'} value={form.value} onChange={e => setForm({...form, value: e.target.value})} required />
          <input type="date" aria-label="Data" className="input" value={form.date} onChange={e => setForm({...form, date: e.target.value})} required />
          <select className="input" aria-label="Categoria do gasto" value={form.category} onChange={e => setForm({...form, category: e.target.value})} required>
            <option value="">Categoria</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="input" aria-label="Conta debitada" value={form.debited} onChange={e => setForm({...form, debited: e.target.value})} required>
            <option value="">Debitado de...</option>
            {debitedSources.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <label className="md:col-span-1 lg:col-span-2 text-sm">Forma de pagamento
           <select className="input" required value={method} onChange={e=>{choose(e.target.value);setDeadline('')}}>
            <option value="">Selecione a forma</option>
            {Object.entries(methods).filter(([k])=>k!=='legacy').map(([k,v])=><option value={k} key={k}>{v}</option>)}
           </select>
          </label>
          <label className="lg:col-span-2 text-sm">Data limite de pagamento{schedule!=='once'?' da primeira ocorrência':''}
           <input className="input" type="date" required min={form.date} value={dueDate} onChange={e=>setDeadline(e.target.value)}/>
          </label>
          <Link className="py-3 text-teal-800 text-sm" to={'/planejamento?mes='+dueDate.slice(0,7)}>Ver baixas por vencimento →</Link>
          <button disabled={isLoading || !categories.length || !debitedSources.length} type="submit" className="btn btn-primary lg:col-span-5 py-2">{editing ? 'Salvar alterações' : online ? 'Lançar Gasto' : 'Salvar offline'}</button>
          {editing && <button type="button" onClick={reset} className="btn btn-secondary py-2">Cancelar</button>}
        </form>
      </div>

      <QueuePanel kind="expense" />
      <ExpenseQuality entries={expenses} />
      {!online && <p className="text-sm text-gray-600">Histórico da última consulta deste mês. Pendências aparecem separadamente.</p>}
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50 text-xs font-medium text-gray-500 uppercase">
            <tr><th className="px-6 py-3 text-left">Descrição</th><th className="px-6 py-3 text-left">Valor</th><th className="px-6 py-3 text-left">Data</th><th className="px-6 py-3 text-left">Categoria</th><th className="px-6 py-3 text-left">Debitado</th><th className="px-6 py-3 text-left">Ações</th></tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {expenses.map(e => (
              <tr key={e.id} id={`expense-${e.id}`} tabIndex={-1} className="hover:bg-gray-50 focus:outline focus:outline-2 focus:outline-teal-600">
                <td data-label="Descrição" className="px-6 py-4 text-sm text-gray-900">{e.description}<ScheduleBadge entry={e} /><small className="block">{methods[e.paymentMethod||'legacy']}{e.dueDate?' · vence '+pretty(dueOn(e)):''}</small></td>
                <td data-label="Valor" className="px-6 py-4 text-sm text-red-600 font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(e.value)}</td>
                <td data-label="Data" className="px-6 py-4 text-sm text-gray-500">{e.date.slice(0, 10).split('-').reverse().join('/')}</td>
                <td data-label="Categoria" className="px-6 py-4 text-sm text-gray-500">{e.category}</td>
                <td data-label="Debitado" className="px-6 py-4 text-sm text-gray-500">{e.debited}</td>
                <td data-label="Ações" className="px-6 py-4 text-sm font-medium flex gap-3">
                  <button aria-label={`Duplicar gasto ${e.description}`} title="Duplicar gasto" onClick={() => duplicate(e)} className="text-teal-700"><Copy className="h-4 w-4" /></button>
                  <button aria-label={`Editar gasto ${e.description}`} onClick={() => editEntry(e)} className="text-primary-600"><Edit className="h-4 w-4" /></button>
                  <button aria-label={`Excluir gasto ${e.description}`} onClick={() => handleDelete(e)} className="text-red-600"><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Expenses;
