import { ScheduleBadge } from '../components/Schedule';
import React, { useState, useEffect, useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import apiService, { 
  Expense, 
  ExpenseCategory, 
  UserIncome, 
  InvestmentPerType,
  Debited
} from '../services/ApiService';


const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#6b7280', '#14b8a6', '#eab308'];

const Dashboard: React.FC = () => {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [userIncomes, setUserIncomes] = useState<UserIncome[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategory[]>([]);
  const [debitedMethods, setDebitedMethods] = useState<Debited[]>([]);
  const [investments, setInvestments] = useState<InvestmentPerType[]>([]);
  
  const [isLoadingExpenses, setIsLoadingExpenses] = useState<boolean>(true);
  const [isLoadingIncomes, setIsLoadingIncomes] = useState<boolean>(true);
  const [isLoadingCategories, setIsLoadingCategories] = useState<boolean>(true);
  const [isLoadingDebited, setIsLoadingDebited] = useState<boolean>(true);
  const [isLoadingInvestments, setIsLoadingInvestments] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'chart' | 'debited' | 'investments'>('chart');

  const [syncRevision, setSyncRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setSyncRevision(n => n + 1);
    window.addEventListener('expenses-synced', refresh);
    window.addEventListener('api-connectivity', refresh);
    window.addEventListener('refresh-ledger', refresh);
    return () => { window.removeEventListener('refresh-ledger', refresh); window.removeEventListener('expenses-synced', refresh); window.removeEventListener('api-connectivity', refresh) };
  }, []);

  const today = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());

  const months = [
    { value: 1, label: 'Janeiro' }, { value: 2, label: 'Fevereiro' },
    { value: 3, label: 'Março' }, { value: 4, label: 'Abril' },
    { value: 5, label: 'Maio' }, { value: 6, label: 'Junho' },
    { value: 7, label: 'Julho' }, { value: 8, label: 'Agosto' },
    { value: 9, label: 'Setembro' }, { value: 10, label: 'Outubro' },
    { value: 11, label: 'Novembro' }, { value: 12, label: 'Dezembro' },
  ];

  const years = Array.from({ length: 5 }, (_, i) => today.getFullYear() - 2 + i);

  useEffect(() => {
    const loadStaticData = async () => {
      setIsLoadingCategories(true);
      setIsLoadingDebited(true);
      try {
        const [catRes, debRes] = await Promise.all([
          apiService.getExpenseCategories(),
          apiService.getDebited()
        ]);
        setExpenseCategories(catRes.value);
        setDebitedMethods(debRes.value);
      } catch (err) {
        setError('Erro ao carregar configurações do dashboard.');
      } finally {
        setIsLoadingCategories(false);
        setIsLoadingDebited(false);
      }
    };
    loadStaticData();
  }, []);

  useEffect(() => {
    let active = true;
    const emptyMonth = (err: {status?: number}) => {
      if (err.status === 404) return { value: [] };
      throw err;
    };
    const loadData = async () => {
      setError('');
      const dateParam = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
      setIsLoadingExpenses(true);
      setIsLoadingIncomes(true);
      setIsLoadingInvestments(true);
      try {
        const [expRes, incRes, invRes] = await Promise.allSettled([
          apiService.getExpenses(dateParam).catch(emptyMonth),
          apiService.getUserIncomes(dateParam).catch(emptyMonth),
          apiService.getInvestmentsPerType(dateParam).catch(emptyMonth)
        ]);
        if (!active) return;
        setExpenses(expRes.status === 'fulfilled' ? expRes.value.value : []);
        setUserIncomes(incRes.status === 'fulfilled' ? incRes.value.value : []);
        setInvestments(invRes.status === 'fulfilled' ? invRes.value.value : []);
        if ([expRes, incRes, invRes].some(result => result.status === 'rejected'))
          setError('Alguns dados deste mês não puderam ser carregados. Reconecte e sincronize para atualizar.');
      } catch (err) {
        if (!active) return;
        setExpenses([]);
        setUserIncomes([]);
        setInvestments([]);
        setError('Dados incompletos para este mês. Reconecte ao servidor para atualizar os totais.');
      }
      finally {
        if (active) {
          setIsLoadingExpenses(false);
          setIsLoadingIncomes(false);
          setIsLoadingInvestments(false);
        }
      }
    };
    loadData();
    return () => { active = false };
  }, [selectedMonth, selectedYear, syncRevision]);

  const totalExpenses = useMemo(() => expenses.reduce((sum, e) => sum + e.value, 0), [expenses]);
  const totalIncomes = useMemo(() => userIncomes.reduce((sum, i) => sum + i.value, 0), [userIncomes]);
  const totalInvested = useMemo(() => investments.reduce((sum, i) => sum + i.valueReached, 0), [investments]);

  const chartData = useMemo(() => {
    const dataMap = new Map<string, number>();
    expenses.forEach(expense => {
      const category = expenseCategories.find(cat => cat.id === expense.idCategory);
      const name = category ? category.name : 'Outros';
      dataMap.set(name, (dataMap.get(name) || 0) + expense.value);
    });
    return Array.from(dataMap.entries()).map(([name, value]) => ({ name, value }));
  }, [expenses, expenseCategories]);

  const debitedSummaryDetailed = useMemo(() => {
    return debitedMethods.map(method => {
      const items = expenses.filter(e => e.idDebited === method.id);
      const total = items.reduce((sum, e) => sum + e.value, 0);
      const percent = totalExpenses > 0 ? (total / totalExpenses) * 100 : 0;
      return { name: method.name, total, percent, items };
    }).filter(item => item.total > 0);
  }, [expenses, debitedMethods, totalExpenses]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  };

  const getDebitedColor = (percent: number) => {
    if (percent < 20) return 'bg-green-500'; 
    if (percent < 50) return 'bg-yellow-500';
    if (percent < 80) return 'bg-orange-500';
    return 'bg-red-500'; 
  };

  const getInvestmentColor = (percent: number) => {
    if (percent < 33) return 'bg-red-500'; 
    if (percent < 66) return 'bg-yellow-500';
    return 'bg-green-500'; 
  };

  const isLoadingOverall = isLoadingExpenses || isLoadingIncomes || isLoadingCategories || isLoadingDebited || isLoadingInvestments;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Financeiro</h1>
        <p className="text-gray-600">Resumo do mês</p>
      </div>

      {error && (
        <div role="alert" className="p-4 bg-red-50 border border-red-200 rounded-lg flex justify-between items-center">
          <p className="text-red-600 text-sm">{error}</p>
          <button aria-label="Fechar erro" onClick={() => setError('')} className="text-red-400 hover:text-red-600">×</button>
        </div>
      )}

      {/* Seletor de Data */}
      <div className="period card p-4 flex items-center justify-center gap-3">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700">Mês:</label>
          <select className="input w-full sm:w-auto" aria-label="Mês" value={selectedMonth} onChange={(e) => setSelectedMonth(Number(e.target.value))} disabled={isLoadingOverall}>
            {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700">Ano:</label>
          <select className="input w-full sm:w-auto" aria-label="Ano" value={selectedYear} onChange={(e) => setSelectedYear(Number(e.target.value))} disabled={isLoadingOverall}>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {/* Cards de Resumo */}
      <div className="summary grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-6">
        <div className="card rounded-2xl p-6 bg-red-50 border border-red-200">
          <h3 className="text-xs font-semibold text-red-700 uppercase mb-2">Total de Gastos</h3>
          <p className="text-2xl font-bold text-red-800">{isLoadingExpenses ? '...' : formatCurrency(totalExpenses)}</p>
        </div>
        <div className="card rounded-2xl p-6 bg-green-50 border border-green-200">
          <h3 className="text-xs font-semibold text-green-700 uppercase mb-2">Total de Rendas</h3>
          <p className="text-2xl font-bold text-green-800">{isLoadingIncomes ? '...' : formatCurrency(totalIncomes)}</p>
          {!isLoadingIncomes && userIncomes.some(i => i.isRecurring) && <p className="text-xs text-green-700 mt-1">
            Recorrentes · {formatCurrency(userIncomes.filter(i => i.isRecurring).reduce((sum, i) => sum + i.value, 0))}
          </p>}
        </div>
        <div className="card rounded-2xl p-6 bg-indigo-50 border border-indigo-200">
          <h3 className="text-xs font-semibold text-indigo-700 uppercase mb-2">Investimentos</h3>
          <p className="text-2xl font-bold text-indigo-800">{isLoadingInvestments ? '...' : formatCurrency(totalInvested)}</p>
        </div>
        <div className="card rounded-2xl p-6 bg-blue-50 border border-blue-200">
          <h3 className="text-xs font-semibold text-blue-700 uppercase mb-2">Saldo Atual</h3>
          <p className="text-2xl font-bold text-blue-800">{isLoadingOverall ? '...' : formatCurrency(totalIncomes - totalExpenses - totalInvested)}</p>
        </div>
      </div>

      <div className="card p-6">
        {/* Navegação por Abas */}
        <div className="chart-tabs flex border-b border-gray-200 mb-6 overflow-x-auto" role="tablist" aria-label="Detalhamento financeiro" onKeyDown={e => {
          const tabs = ['chart','debited','investments'] as const
          const index = tabs.indexOf(activeTab)
          const next = e.key === 'ArrowRight' ? (index + 1) % tabs.length : e.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1
          if (next < 0) return
          e.preventDefault()
          setActiveTab(tabs[next])
          e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
        }}>
          <button id="finance-tab-chart" role="tab" aria-selected={activeTab === 'chart'} aria-controls="finance-panel-chart" tabIndex={activeTab === 'chart' ? 0 : -1} onClick={() => setActiveTab('chart')} className={`px-6 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${activeTab === 'chart' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}>Gráfico de Gastos</button>
          <button id="finance-tab-debited" role="tab" aria-selected={activeTab === 'debited'} aria-controls="finance-panel-debited" tabIndex={activeTab === 'debited' ? 0 : -1} onClick={() => setActiveTab('debited')} className={`px-6 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${activeTab === 'debited' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}>Gastos por Débito</button>
          <button id="finance-tab-investments" role="tab" aria-selected={activeTab === 'investments'} aria-controls="finance-panel-investments" tabIndex={activeTab === 'investments' ? 0 : -1} onClick={() => setActiveTab('investments')} className={`px-6 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${activeTab === 'investments' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'}`}>Investimentos</button>
        </div>

        <div className="sm:min-h-[450px]">
          {activeTab === 'chart' && (
            <div id="finance-panel-chart" role="tabpanel" aria-labelledby="finance-tab-chart" tabIndex={0} className="h-60 sm:h-[450px]">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={chartData} cx="50%" cy="50%" innerRadius="47%" outerRadius="78%" paddingAngle={5} dataKey="value">
                      {chartData.map((_, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke="none" />)}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatCurrency(v)} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                    <Legend verticalAlign="bottom" wrapperStyle={{ maxHeight: 96, overflowY: "auto", fontSize: 13 }} formatter={(name, _, index) => name + " · " + (totalExpenses ? chartData[index].value / totalExpenses * 100 : 0).toFixed(0) + "%"}/>
                  </PieChart>
                </ResponsiveContainer>
              ) : <div className="flex items-center justify-center h-full text-gray-400">Nenhum gasto registrado.</div>}
            </div>
          )}

          {activeTab === 'debited' && (
            <div id="finance-panel-debited" role="tabpanel" aria-labelledby="finance-tab-debited" tabIndex={0} className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {debitedSummaryDetailed.map((deb, idx) => (
                <div key={idx} className="p-6 border border-gray-100 bg-gray-50/30 rounded-3xl">
                  <div className="flex flex-wrap gap-2 justify-between items-start mb-4">
                    <div>
                      <h4 className="font-black text-gray-900 text-xl">{deb.name}</h4>
                      <p className="text-xs text-gray-400 font-bold uppercase">Representação no Orçamento</p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black text-gray-900">{formatCurrency(deb.total)}</span>
                      <p className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full inline-block ml-2 ${deb.percent > 75 ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'}`}>
                        {deb.percent.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-4 mb-6 overflow-hidden p-1">
                    <div className={`h-full rounded-full transition-all duration-1000 ${getDebitedColor(deb.percent)}`} style={{ width: `${Math.min(deb.percent, 100)}%` }}></div>
                  </div>
                  <div className="space-y-3">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2">Detalhes dos Lançamentos</p>
                    {deb.items.map((item, i) => (
                      <div key={i} className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 font-medium">{item.description}<ScheduleBadge entry={item} /></span>
                        <span className="font-bold text-gray-800">{formatCurrency(item.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'investments' && (
            <div id="finance-panel-investments" role="tabpanel" aria-labelledby="finance-tab-investments" tabIndex={0} className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {investments.map((inv) => (
                <div key={inv.idInvestmentType} className="p-6 border border-indigo-50 bg-indigo-50/30 rounded-3xl">
                  <div className="flex flex-wrap gap-2 justify-between items-start mb-4">
                    <div>
                      <h4 className="font-black text-gray-900 text-xl">{inv.descriptionInvestmentType}</h4>
                      <p className="text-xs text-gray-400 font-bold uppercase">Meta: {formatCurrency(inv.value)}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black text-indigo-600">{formatCurrency(inv.valueReached)}</span>
                      <p className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full inline-block ml-2 ${inv.percentage >= 100 ? 'bg-green-100 text-green-700' : 'bg-indigo-100 text-indigo-700'}`}>
                        {inv.percentage}%
                      </p>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-4 mb-6 overflow-hidden p-1">
                    <div className={`h-full rounded-full transition-all duration-1000 ${getInvestmentColor(inv.percentage)}`} style={{ width: `${Math.min(inv.percentage, 100)}%` }}></div>
                  </div>
                  <div className="space-y-3">
                    <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest border-b border-indigo-100 pb-2">Extrato de Aportes</p>
                    {inv.investments.map((item) => (
                      <div key={item.idInvestment} className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 font-medium">{item.descriptionInvestment}</span>
                        <span className="font-bold text-gray-800">{formatCurrency(item.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
