import { confirmExit } from '../services/expenseQueue';
import FinanceChat from './FinanceChat';
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  Plus, Target, BookOpen, Heart, Dumbbell, Utensils, Sun, RefreshCw, CalendarDays, PieChart,
  LayoutDashboard, 
  TrendingUp, 
  DollarSign, 
  Receipt, 
  LogOut,
  Wallet,
  Tag,
  CreditCard,
  BarChart3,
  Menu,
  LineChart
} from 'lucide-react';
import SyncBanner from './SyncBanner';
import apiService from '../services/ApiService';

interface LayoutProps {
  children: React.ReactNode;
  onLogout: () => void;
}

const Layout: React.FC<LayoutProps> = ({ children, onLogout }) => {
  const location = useLocation();
  const [revision, refresh] = React.useReducer(n => n + 1, 0);

  const navigation = [
    { name: 'Meu dia', href: '/meu-dia', icon: Sun },
    { name: 'Central de metas', href: '/metas', icon: Target },
    { name: 'Resumo semanal', href: '/semana', icon: BarChart3 },
    { name: 'Anotações', href: '/notas', icon: BookOpen },
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Tipos de Renda', href: '/income-types', icon: TrendingUp },
    { name: 'Rendas', href: '/income', icon: DollarSign },
    { name: 'Gastos', href: '/expenses', icon: Receipt },
    { name: 'Categorias de Gastos', href: '/expense-categories', icon: Tag },
    { name: 'Debitado', href: '/debited', icon: CreditCard }, 
    { name: 'Tipos de Investimento', href: '/investment-types', icon: BarChart3 },
    { name: 'Investimentos', href: '/investments', icon: LineChart },
    { name: 'Meus treinos', href: '/treinos', icon: Dumbbell },
    { name: 'Nutrição e água', href: '/nutricao', icon: Utensils },
    { name: 'Cronograma', href: '/agenda', icon: CalendarDays },
    { name: 'Distribuição de ativos financeiros', href: '/patrimonio', icon: PieChart },
    { name: 'Sincronização', href: '/sync', icon: RefreshCw },
  ];

  const more = React.useRef<HTMLDialogElement>(null);
  const quick = React.useRef<HTMLDialogElement>(null)
  const finance = React.useRef<HTMLDialogElement>(null)
  const health = React.useRef<HTMLDialogElement>(null)
  const secondary = navigation.filter(item=>!['/meu-dia','/income','/expenses','/investments','/dashboard','/nutricao','/treinos'].includes(item.href))
  const sheet=(ref:React.RefObject<HTMLDialogElement>,title:string,items:string[][])=>
    <dialog ref={ref} aria-label={title} className="menu-sheet w-full max-w-md rounded-t-2xl p-4 backdrop:bg-gray-900/40" onClick={e=>{if(e.target===ref.current)ref.current.close()}}>
      <h2 className="font-semibold text-lg mb-3">{title}</h2>
      <div className="grid grid-cols-2 gap-2">{items.map(([label,url])=><Link className="bg-teal-50 rounded-xl p-3 text-teal-900 font-medium" key={label} to={url} onClick={()=>ref.current?.close()}>{label}</Link>)}</div>
      <button className="btn btn-secondary w-full mt-3 py-3" onClick={()=>ref.current?.close()}>Fechar</button>
    </dialog>

  const handleLogout = async () => {
    if (!await confirmExit()) return;
    try {
      await apiService.logout();
      onLogout();
    } catch (error) {
      console.error('Erro no logout:', error);
      onLogout();
    }
  };

  return (
    <div className="app-shell flex h-screen flex-col lg:flex-row bg-gray-50">
      {/* Sidebar */}
      <div className="hidden lg:flex w-64 shrink-0 overflow-y-auto bg-gray-800 text-white flex-col">
        {/* Logo */}
        <div className="p-6 border-b border-gray-700">
          <div className="flex items-center space-x-3">
            <Wallet className="h-8 w-8 text-primary-400" />
            <h1 className="text-xl font-bold">FinanceApp</h1>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-4 py-6 space-y-2">
          <button className="btn p-3 w-full bg-teal-700" onClick={()=>quick.current?.showModal()}>+ Registrar</button>
          {navigation.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.href;
            
            return (
              <Link
                key={item.name}
                to={item.href}
                className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-primary-600 text-white'
                    : 'text-gray-300 hover:bg-gray-700 hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="font-medium">{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="p-4 border-t border-gray-700">
          <button
            onClick={handleLogout}
            className="flex items-center space-x-3 px-4 py-3 w-full text-gray-300 hover:bg-gray-700 hover:text-white rounded-lg transition-colors"
          >
            <LogOut className="h-5 w-5" />
            <span className="font-medium">Sair</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-col flex-1 min-w-0 min-h-0">
        <header className="shrink-0 max-h-[40dvh] overflow-y-auto">
          <SyncBanner login={() => { apiService.removeToken(); onLogout(); }} />
        </header>
        <main key={location.pathname + location.search + revision} className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 lg:p-8 !pb-24">
          {import.meta.env.VITE_DIARY_BETA==='1'&&<p className="mb-3 text-xs rounded-lg p-2 bg-amber-100 text-amber-900">Meu dia · TESTE · Finanças somente para consulta</p>}
          {children}
        </main>
      </div>
      <nav aria-label="Navegação principal" className="mobile-nav lg:hidden grid grid-cols-5 shrink-0 bg-white border-t text-gray-500">
        <Link to="/meu-dia" aria-current={location.pathname==='/meu-dia'?'page':undefined}><Sun size={21}/>Hoje</Link>
        <button onClick={()=>finance.current?.showModal()}><Wallet size={21}/>Finanças</button>
        <button className="text-white bg-teal-800 rounded-2xl" onClick={()=>quick.current?.showModal()}><Plus size={22}/>Registrar</button>
        <button onClick={()=>health.current?.showModal()}><Heart size={21}/>Saúde</button>
        <button onClick={() => more.current?.showModal()} aria-haspopup="dialog"
          className={secondary.some(item => item.href === location.pathname) ? 'text-primary-700' : ''}>
          <Menu size={21} />Mais
        </button>
      </nav>
      {sheet(quick,'Registro rápido',[['Gasto','/expenses'],['Renda','/income'],['Investimento','/investments'],['Alimentação','/nutricao?abrir=alimento'],['Água','/nutricao?abrir=agua'],['Treino','/treinos'],['Peso','/nutricao?abrir=peso'],['Compromisso','/agenda'],['Anotação','/notas']])}
      {sheet(finance,'Finanças',[['Resumo','/dashboard'],['Gastos','/expenses'],['Rendas','/income'],['Investimentos','/investments'],['Patrimônio','/patrimonio'],['Metas','/metas']])}
      {sheet(health,'Saúde',[['Nutrição e água','/nutricao'],['Meus treinos','/treinos'],['Peso','/nutricao?abrir=peso'],['Metas','/metas']])}
      <FinanceChat onChange={refresh} />
      <dialog ref={more} aria-label="Mais opções" className="menu-sheet w-full max-w-md rounded-t-2xl p-4 backdrop:bg-gray-900/40"
        onClick={event => { if (event.target === more.current) more.current.close(); }}>
        {secondary.map(({ href, name, icon: Icon }) => (
          <Link key={href} to={href} onClick={() => more.current?.close()} className="flex gap-3 items-center p-3">
            <Icon size={20} />{name}
          </Link>
        ))}
        <button onClick={handleLogout} className="flex gap-3 items-center p-3 text-red-700 w-full"><LogOut size={20} />Sair</button>
        <button className="btn btn-secondary w-full py-3" onClick={() => more.current?.close()}>Fechar</button>
      </dialog>
    </div>
  );
};

export default Layout;
