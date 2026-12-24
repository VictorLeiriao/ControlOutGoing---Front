import {Goals,Notes,Weekly} from './pages/Pocket'
import Training from './pages/Training'
import Nutrition from './pages/Nutrition'
import Reminders from './components/Reminders'
import Today from './pages/Today'
import { Agenda, Assets } from './pages/Personal'
import SyncCenter from './pages/SyncCenter';
import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { session } from './services/expenseQueue';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import IncomeTypes from './pages/IncomeTypes';
import Income from './pages/Income';
import Expenses from './pages/Expenses';
import ExpenseCategories from './pages/ExpenseCategories';
import Debited from './pages/Debited'; 
import Layout from './components/Layout';
import InvestmentTypes from './pages/InvestmentTypes'; 
import Investments from './pages/Investments';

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
      <div className="min-h-screen bg-gray-50">
         {isAuthenticated && <Reminders/>}
        <Routes>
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
        </Routes>
      </div>
    </Router>
  );
}

export default App;