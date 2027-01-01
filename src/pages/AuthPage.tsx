import React, { useState } from 'react';
import apiService, { LoginRequest, RegisterRequest, ApiError } from '../services/ApiService';

interface AuthPageProps {
  onLogin: () => void;
}

const AuthPage: React.FC<AuthPageProps> = ({ onLogin }) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register' | 'recover'>('login');
  const [recovery,setRecovery]=useState({userName:'',code:'',password:''})
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>('');
  const [challenge,setChallenge]=useState<{id:string,token:string}|null>(null);
  const [secondCode,setSecondCode]=useState('');
  
  const [loginForm, setLoginForm] = useState<LoginRequest>({
    userName: '',
    password: ''
  });
  
  const [registerForm, setRegisterForm] = useState<RegisterRequest>({
    userName: '',
    email: '',
    document: '',
    password: ''
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const response = await apiService.login(loginForm);
      
      if (response.requiresTwoFactor && response.challengeId && response.challengeToken) {
        setChallenge({id:response.challengeId,token:response.challengeToken});
        setLoginForm(previous=>({...previous,password:''}));
      } else if (response.success) {
        onLogin();
      } else {
        setError(response.message || 'Erro no login');
      }
    } catch (error) {
      const apiError = error as ApiError;
      setError(apiError.message || 'Erro de conexão');
      console.error('Erro no login:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const finishLogin=async(e:React.FormEvent)=>{
    e.preventDefault();if(!challenge)return;
    setIsLoading(true);setError('');
    try{
      const result=await apiService.completeTwoFactorLogin(challenge.id,challenge.token,secondCode.trim());
      if(result.success){setChallenge(null);setSecondCode('');onLogin()}
      else setError(result.message||'Código inválido.');
    }catch(failure){setError((failure as ApiError).message||'Não foi possível validar o código.');}
    finally{setIsLoading(false)}
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const response = await apiService.register(registerForm);
      
      if (response.success) {
        console.log('Cadastro realizado com sucesso:', response.user);
        onLogin();
      } else {
        setError(response.message || 'Erro no cadastro');
      }
    } catch (error) {
      const apiError = error as ApiError;
      setError(apiError.message || 'Erro de conexão');
      console.error('Erro no cadastro:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const clearError = () => {
    setError('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-gray-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="card p-8">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Meu Dia</h1>
            <p className="text-gray-600">Sua rotina, finanças e saúde em um só lugar</p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg" role="alert">
              <div className="flex justify-between items-center">
                <p className="text-red-600 text-sm">{error}</p>
                <button
                  onClick={clearError}
                  type="button"
                  aria-label="Fechar mensagem"
                  className="text-red-400 hover:text-red-600 ml-2"
                >
                  ×
                </button>
              </div>
            </div>
          )}

          {/* Tabs */}
          <div className="flex mb-6 bg-gray-100 rounded-lg p-1" role="tablist" aria-label="Acesso à conta">
            <button
              role="tab" aria-selected={activeTab==='login'} type="button"
              className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'login'
                  ? 'bg-white text-primary-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
              onClick={() => {
                setActiveTab('login');
                clearError();
              }}
            >
              Login
            </button>
            <button
              role="tab" aria-selected={activeTab==='register'} type="button"
              className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'register'
                  ? 'bg-white text-primary-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
              onClick={() => {
                setActiveTab('register');
                setChallenge(null);
                setSecondCode('');
                clearError();
              }}
            >
              Cadastro
            </button>
            <button role="tab" aria-selected={activeTab==='recover'} type="button" className={'flex-1 py-2 px-4 rounded-md text-sm font-medium '+(activeTab==='recover'?'bg-white text-primary-600 shadow-sm':'text-gray-600')} onClick={()=>{setActiveTab('recover');setChallenge(null);setSecondCode('');clearError()}}>Recuperar</button>
          </div>

          {activeTab==='recover'&&<form className="space-y-4" onSubmit={async e=>{e.preventDefault();setIsLoading(true);setError('');try{await apiService.authenticatedRequest('/recovery/reset',{method:'POST',body:JSON.stringify(recovery)});setActiveTab('login');setError('Senha alterada. Entre com a nova senha.')}catch{setError('Código inválido ou expirado.')}finally{setIsLoading(false)}}}><label className="block">Usuário<input className="input" autoComplete="username" required value={recovery.userName} onChange={e=>setRecovery({...recovery,userName:e.target.value})}/></label><label className="block">Código de recuperação<input className="input" autoComplete="off" required value={recovery.code} onChange={e=>setRecovery({...recovery,code:e.target.value})}/></label><label className="block">Nova senha<input className="input" type="password" autoComplete="new-password" minLength={8} required value={recovery.password} onChange={e=>setRecovery({...recovery,password:e.target.value})}/></label><button className="btn btn-primary w-full" disabled={isLoading}>Trocar senha</button></form>}

          {/* Login Form */}
          {activeTab === 'login' && challenge && <form onSubmit={finishLogin} className="space-y-4"><h2 className="font-semibold">Segundo fator</h2><p className="text-sm">Informe o código do aplicativo autenticador ou um código de recuperação.</p><label className="block">Código<input className="input w-full" value={secondCode} onChange={e=>setSecondCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" maxLength={32} required autoFocus disabled={isLoading}/></label><button className="btn btn-primary w-full" disabled={isLoading}>Confirmar código</button><button type="button" className="btn btn-secondary w-full" onClick={()=>{setChallenge(null);setSecondCode('');setError('')}}>Voltar ao login</button></form>}
          {activeTab === 'login' && !challenge && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="userName" className="block text-sm font-medium text-gray-700 mb-1">
                  Usuário
                </label>
                <input
                  type="text"
                  id="userName"
                  className="input"
                  value={loginForm.userName}
                  onChange={(e) => setLoginForm({ ...loginForm, userName: e.target.value })}
                  disabled={isLoading}
                  required
                />
              </div>
              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                  Senha
                </label>
                <input
                  type="password"
                  id="password"
                  className="input"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  disabled={isLoading}
                  required
                />
              </div>
              <button 
                type="submit" 
                className="btn btn-primary w-full h-12 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isLoading}
              >
                {isLoading ? 'Entrando...' : 'Entrar'}
              </button>
            </form>
          )}

          {/* Register Form */}
          {activeTab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label htmlFor="reg-userName" className="block text-sm font-medium text-gray-700 mb-1">
                  Usuário
                </label>
                <input
                  type="text"
                  id="reg-userName"
                  className="input"
                  value={registerForm.userName}
                  onChange={(e) => setRegisterForm({ ...registerForm, userName: e.target.value })}
                  disabled={isLoading}
                  required
                />
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  id="email"
                  className="input"
                  value={registerForm.email}
                  onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })}
                  disabled={isLoading}
                  required
                />
              </div>
              <div>
                <label htmlFor="document" className="block text-sm font-medium text-gray-700 mb-1">
                  Documento
                </label>
                <input
                  type="text"
                  id="document"
                  className="input"
                  value={registerForm.document}
                  onChange={(e) => setRegisterForm({ ...registerForm, document: e.target.value })}
                  disabled={isLoading}
                  required
                />
              </div>
              <div>
                <label htmlFor="reg-password" className="block text-sm font-medium text-gray-700 mb-1">
                  Senha
                </label>
                <input
                  type="password"
                  id="reg-password"
                  className="input"
                  value={registerForm.password}
                  onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
                  disabled={isLoading}
                  required
                />
              </div>
              <button 
                type="submit" 
                className="btn btn-primary w-full h-12 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isLoading}
              >
                {isLoading ? 'Criando Conta...' : 'Criar Conta'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
