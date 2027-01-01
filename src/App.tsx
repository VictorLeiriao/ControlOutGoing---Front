import {lazy,Suspense,useEffect,useState} from 'react'
import {AutoReport} from './components/Report'
import {DeviceGate} from './pages/Preferences'
import Reminders from './components/Reminders'
import Today from './pages/Today'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { session } from './services/expenseQueue';
import AuthPage from './pages/AuthPage';
import Layout from './components/Layout';
const Notifications=lazy(()=>import('./pages/Notifications'))
const Preferences=lazy(()=>import('./pages/Preferences'))
const AdminAgent=lazy(()=>import('./pages/AdminAgent'))
const Health=lazy(()=>import('./pages/Health'))
const Trader=lazy(()=>import('./pages/Trader'))
const Planning=lazy(()=>import('./pages/Planning'))
const Goals=lazy(()=>import('./pages/Pocket').then(m=>({default:m.Goals})))
const Notes=lazy(()=>import('./pages/Pocket').then(m=>({default:m.Notes})))
const Weekly=lazy(()=>import('./pages/Pocket').then(m=>({default:m.Weekly})))
const Training=lazy(()=>import('./pages/Training'))
const Nutrition=lazy(()=>import('./pages/Nutrition'))
const Inbox=lazy(()=>import('./pages/Inbox'))
const Search=lazy(()=>import('./pages/Search'))
const Focus=lazy(()=>import('./pages/Focus'))
const Family=lazy(()=>import('./pages/Family'))
const Agenda=lazy(()=>import('./pages/Personal').then(m=>({default:m.Agenda})))
const Assets=lazy(()=>import('./pages/Personal').then(m=>({default:m.Assets})))
const SyncCenter=lazy(()=>import('./pages/SyncCenter'))
const Dashboard=lazy(()=>import('./pages/Dashboard'))
const IncomeTypes=lazy(()=>import('./pages/IncomeTypes'))
const Income=lazy(()=>import('./pages/Income'))
const Expenses=lazy(()=>import('./pages/Expenses'))
const ExpenseCategories=lazy(()=>import('./pages/ExpenseCategories'))
const Debited=lazy(()=>import('./pages/Debited'))
const InvestmentTypes=lazy(()=>import('./pages/InvestmentTypes'))
const Investments=lazy(()=>import('./pages/Investments'))

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(session()));

  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key === 'authToken' || event.key === null) window.location.reload();
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);

  const handleLogin = () => {
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
  };

  return (
    <Router>
      <DeviceGate key={String(isAuthenticated)}>
      <div className="min-h-screen bg-gray-50">
         {isAuthenticated && <><Reminders/><AutoReport/></>}
        <Suspense fallback={<main className="max-w-2xl mx-auto p-6" role="status">Carregando área…</main>}><Routes>
          <Route path="/buscar" element={isAuthenticated?<Layout onLogout={handleLogout}><Search/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/familia" element={isAuthenticated?<Layout onLogout={handleLogout}><Family/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/foco" element={isAuthenticated?<Layout onLogout={handleLogout}><Focus/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/entrada" element={isAuthenticated?<Layout onLogout={handleLogout}><Inbox/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/avisos" element={isAuthenticated?<Layout onLogout={handleLogout}><Notifications/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/preferencias" element={isAuthenticated?<Layout onLogout={handleLogout}><Preferences/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/agente-admin" element={isAuthenticated?<Layout onLogout={handleLogout}><AdminAgent/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/saude" element={isAuthenticated?<Layout onLogout={handleLogout}><Health/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/trader" element={isAuthenticated?<Layout onLogout={handleLogout}><Trader/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/planejamento"  element={isAuthenticated?<Layout onLogout={handleLogout}><Planning/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/metas" element={isAuthenticated?<Layout onLogout={handleLogout}><Goals/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/notas" element={isAuthenticated?<Layout onLogout={handleLogout}><Notes/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/semana" element={isAuthenticated?<Layout onLogout={handleLogout}><Weekly/></Layout>:<Navigate to="/auth" replace/>}/>
          <Route path="/treinos" element={isAuthenticated ?
            <Layout onLogout={handleLogout}><Training /></Layout> :
            <Navigate to="/auth" replace />} />
          <Route path="/nutricao" element={isAuthenticated ?
            <Layout onLogout={handleLogout}><Nutrition /></Layout> :
            <Navigate to="/auth" replace />} />
          <Route path="/sync" element={isAuthenticated ?
            <Layout onLogout={handleLogout}><SyncCenter /></Layout> :
            <Navigate to="/auth" replace />} />
          <Route path="/meu-dia" element={isAuthenticated ?
            <Layout onLogout={handleLogout}><Today /></Layout> :
            <Navigate to="/auth" replace />} />
          <Route path="/agenda" element={isAuthenticated ?
            <Layout onLogout={handleLogout}><Agenda /></Layout> :
            <Navigate to="/auth" replace />} />
          <Route path="/patrimonio" element={isAuthenticated ?
            <Layout onLogout={handleLogout}><Assets /></Layout> :
            <Navigate to="/auth" replace />} />
          {/* Rota de Autenticação */}
          <Route 
            path="/auth" 
            element={
              !isAuthenticated ? (
                <AuthPage onLogin={handleLogin} />
              ) : (
                <Navigate to={navigator.onLine && !session()?.expired ? "/meu-dia" : "/expenses"} replace />
              )
            } 
          />

          {/* Rota Dashboard */}
          <Route 
            path="/dashboard" 
            element={
              isAuthenticated ? (
                <Layout onLogout={handleLogout}>
                  <Dashboard />
                </Layout>
              ) : (
                <Navigate to="/auth" replace />
              )
            } 
          />

          {/* Rota Tipos de Renda */}
          <Route 
            path="/income-types" 
            element={
              isAuthenticated ? (
                <Layout onLogout={handleLogout}>
                  <IncomeTypes />
                </Layout>
              ) : (
                <Navigate to="/auth" replace />
              )
            } 
          />

          {/* Rota Rendas */}
          <Route 
            path="/income" 
            element={
              isAuthenticated ? (
                <Layout onLogout={handleLogout}>
                  <Income />
                </Layout>
              ) : (
                <Navigate to="/auth" replace />
              )
            } 
          />

          {/* Rota Gastos */}
          <Route 
            path="/expenses" 
            element={
              isAuthenticated ? (
                <Layout onLogout={handleLogout}>
                  <Expenses />
                </Layout>
              ) : (
                <Navigate to="/auth" replace />
              )
            } 
          />

          {/* Rota Categorias de Gastos */}
          <Route 
            path="/expense-categories" 
            element={
              isAuthenticated ? (
                <Layout onLogout={handleLogout}>
                  <ExpenseCategories />
                </Layout>
              ) : (
                <Navigate to="/auth" replace />
              )
            } 
          />

          {/* Rota Debitado */}
          <Route 
            path="/debited" 
            element={
              isAuthenticated ? (
                <Layout onLogout={handleLogout}>
                  <Debited />
                </Layout>
              ) : (
                <Navigate to="/auth" replace />
              )
            } 
          />

          {/* Rota para Tipos de Investimento */}
          <Route 
            path="/investment-types" 
            element={
              isAuthenticated ? (
                <Layout onLogout={handleLogout}>
                  <InvestmentTypes />
                </Layout>
              ) : (
                <Navigate to="/auth" replace />
              )
            } 
          />

          {/* Nova Rota para Lançamento de Investimentos */}
          <Route 
            path="/investments" 
            element={
              isAuthenticated ? (
                <Layout onLogout={handleLogout}>
                  <Investments />
                </Layout>
              ) : (
                <Navigate to="/auth" replace />
              )
            } 
          />

          {/* Redirecionamentos de Fallback */}
          <Route path="/" element={<Navigate to="/auth" replace />} />
          <Route path="*" element={<Navigate to={isAuthenticated ? "/meu-dia" : "/auth"} replace />} />
        </Routes></Suspense>
      </div>
      </DeviceGate>
    </Router>
  );
}

export default App;
