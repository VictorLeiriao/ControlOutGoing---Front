import { setReachable, snapshot, snapshotKey, tokenSession } from './localData'
export interface LoginRequest {
  userName: string;
  password: string;
}

export interface LoginResponse {
  success?: boolean;
  token?: string;
  requiresTwoFactor?: boolean;
  challengeId?: string;
  challengeToken?: string;
  user?: {
    id: string;
    userName: string;
    email?: string;
  };
  message?: string;
}

export interface RegisterRequest {
  userName: string;
  email: string;
  document: string;
  password: string;
}

export interface RegisterResponse {
  success: boolean;
  token?: string;
  user?: {
    id: string;
    userName: string;
    email: string;
  };
  message?: string;
}

export interface ApiError {
  success: false;
  message: string;
  status?: number;
}

export interface IncomeType {
  id: number;
  name: string;
  description: string;
}

export interface UpdateIncomeTypeRequest extends IncomeTypeRequest { id: number }

export interface IncomeTypeRequest {
  name: string;
  description: string;
}

export interface IncomeTypeResponse {
  id?: number;
  name?: string;
  description?: string;
}

export interface GetIncomeTypesResponse {
  value: IncomeType[];
  formatters: unknown[];
  contentTypes: unknown[];
  declaredType: null;
  statusCode: number;
}

export interface UserIncomeRequest {
  isRecurring?: boolean;
  value: number;
  idIncome: number;
  date: string; // ISO 8601 format
}

export interface UserIncomeResponse {
}

export interface ExpenseCategory {
  id: number;
  name: string;
}

export interface ExpenseCategoryRequest {
  name: string;
}

export interface UpdateExpenseCategoryRequest {
  id: number;
  name: string;
}

export interface ExpenseCategoryResponse {
  id?: number;
  name?: string;
}

export interface UpdateExpenseCategoryResponse {
  value: ExpenseCategory;
  formatters: unknown[];
  contentTypes: unknown[];
  declaredType: null;
  statusCode: number;
}

export interface GetExpenseCategoriesResponse {
  value: ExpenseCategory[];
  formatters: unknown[];
  contentTypes: unknown[];
  declaredType: null;
  statusCode: number;
}

export interface ExpenseRequest {
  paymentMethod?:string | null;
  dueDate?:string | null;
  isRecurring?: boolean;
  installmentCount?: number;
  description: string;
  value: number;
  date: string; // ISO 8601 format
  idCategory: number;
  idSubCategory: number | null;
  idDebited: number; 
}

export interface ExpenseResponse {
}

export interface Expense {
  paymentMethod?:string | null;
  dueDate?:string | null;
  isRecurring?: boolean;
  installmentCount?: number;
  startDate?: string;
  installmentNumber?: number;
  id: number;
  idUser: number;
  description: string;
  value: number;
  date: string;
  idCategory: number;
  idSubCategory: number | null;
  idDebited: number;
}

export interface GetExpensesResponse {
  value: Expense[];
  formatters: unknown[];
  contentTypes: unknown[];
  declaredType: null;
  statusCode: number;
}

export interface UserIncome {
  isRecurring?: boolean;
  startDate?: string;
  id: number;
  idIncome: number;
  date: string;
  value: number;
}

export interface GetUserIncomesResponse {
  value: UserIncome[];
  formatters: unknown[];
  contentTypes: unknown[];
  declaredType: null;
  statusCode: number;
}

export interface Debited {
  value: number;
  id: number;
  name: string;
}

export interface DebitedRequest {
  name: string;
}

export interface GetDebitedResponse {
  value: Debited[];
  formatters: unknown[];
  contentTypes: unknown[];
  declaredType: null;
  statusCode: number;
}

// INTERFACES PARA INVESTIMENTOS
export interface InvestmentItem {
  idInvestment: number;
  descriptionInvestment: string;
  value: number;
}

export interface InvestmentPerType {
  idInvestmentType: number;
  descriptionInvestmentType: string;
  value: number; // Meta/Objetivo
  valueReached: number; // Valor já investido
  percentage: number;
  investments: InvestmentItem[];
}

export interface GetInvestmentsPerTypeResponse {
  value: InvestmentPerType[];
  formatters: unknown[];
  contentTypes: unknown[];
  declaredType: null;
  statusCode: number;
}

export interface InvestmentType {
  id: number;
  description: string;
  value: number;
}

export interface InvestmentTypeRequest {
  description: string;
  value: number;
}

export interface GetInvestmentTypesResponse {
  value: InvestmentType[];
  formatters: unknown[];
  contentTypes: unknown[];
  declaredType: null;
  statusCode: number;
}

export interface Investment {
  id: number;
  description: string;
  value: number;
  idInvestimentType: number;
  date: string;
}

export interface InvestmentRequest {
  idInvestmentType: number;
  description: string;
  value: number;
  date: string;
}

export interface GetInvestmentsResponse {
  value: Investment[];
  formatters: unknown[];
  contentTypes: unknown[];
  declaredType: null;
  statusCode: number;
}

class ApiService {
  private baseUrl: string;
  private token: string | null = null;

  constructor(baseUrl: string = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5057/api/v1' : '/api/v1')) {
    this.baseUrl = baseUrl;
    this.token = localStorage.getItem('authToken');
  }

  async probe() {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4500)
    try {
      const r = await fetch(this.baseUrl + '/Health', { signal: controller.signal, cache: 'no-store' })
      setReachable(r.ok && !r.headers.get('content-type')?.includes('text/html'))
    } catch { setReachable(false) }
    finally { clearTimeout(timeout) }
  }

  private async makeRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const key = snapshotKey(this.token, endpoint, options.method)
    const cached = async () => {
      const result = key && await snapshot<T>(key).catch(() => undefined)
      const monthly = /^\/(OutGoing|User\/UserIncome)\?date=(\d{4})-(\d{2})-\d{2}$/i.exec(endpoint)
      const cachedValue = result as {value?:unknown[]} | undefined
      if (key && monthly && (!result || (Array.isArray(cachedValue?.value) && !cachedValue.value.length))) {
        const history = await snapshot<{value: Array<{date:string,isRecurring?:boolean,startDate?:string}>}>(
          [key[0], '/' + monthly[1]]).catch(() => undefined)
        if (Array.isArray(history?.value)) {
          const month = monthly[2] + '-' + monthly[3]
          const projected = history.value.flatMap(item => {
            const entryMonth = item.date.slice(0, 7)
            if (entryMonth === month) return [item]
            if (!item.isRecurring || entryMonth > month) return []
            const day = Number(item.date.slice(8, 10))
            const lastDay = new Date(Number(monthly[2]), Number(monthly[3]), 0).getDate()
            return [{...item, startDate: item.startDate || item.date,
              date: month + '-' + String(Math.min(day, lastDay)).padStart(2, '0') + item.date.slice(10)}]
          })
          if (projected.length || result === undefined) return { value: projected } as T
        }
      }
      if (result !== undefined) return result
      throw { success: false, message: 'Sem cópia local para esta consulta. Reconecte ao servidor.' }
    }
    if (key && (!navigator.onLine || tokenSession(this.token)?.expired)) return cached()
    const url = `${this.baseUrl}${endpoint}`;
    
    const defaultHeaders: HeadersInit = {
      'Content-Type': 'application/json',
    };

    if (this.token) {
      defaultHeaders['Authorization'] = `Bearer ${this.token}`;
    }

    const config: RequestInit = {
      ...options,
      headers: {
        ...defaultHeaders,
        ...options.headers,
      },
    };

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), key ? 5000 : 15000)
    config.signal ??= controller.signal
    try {
      const response = await fetch(url, config);
      if (key && response.status >= 500) {
        setReachable(false)
        return cached()
      }
      if (!key) setReachable(true)
      if (key && response.status === 404) {
        const empty = { value: [] } as T
        await snapshot(key, empty).catch(() => {})
        return empty
      }
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        
        let errorMessage = errorData.message || `HTTP Error: ${response.status}`;
        if (errorData.errors && errorData.errors.length > 0) {
          errorMessage = errorData.errors[0].message;
        }

        throw {
          success: false,
          message: errorMessage,
          status: response.status,
        } as ApiError;
      }

      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const data = await response.json()
        if (key && Array.isArray(data?.value)) await snapshot(key, data).catch(() => {})
        return data
      } else {
        return { statusCode: response.status } as unknown as T;
      }

    } catch (error) {
      if (error && typeof error === 'object' && 'success' in error) {
        throw error;
      }
      
      setReachable(false)
      if (key) return cached()
      throw { success: false, message: 'Servidor indisponível. Confira o PC e o Tailscale.' } as ApiError
    } finally { clearTimeout(timer) }
  }

  async login(credentials: LoginRequest): Promise<LoginResponse> {
    try {
      const response = await this.makeRequest<LoginResponse>('/user/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });

      const result = (response as { value?: typeof response }).value ?? response;
      if (result.success && result.token) this.setToken(result.token);
      return result;
    } catch (error) {
      console.error('Erro no login:', error);
      throw error;
    }
  }

  async completeTwoFactorLogin(challengeId:string,challengeToken:string,code:string):Promise<LoginResponse> {
    const response=await this.makeRequest<LoginResponse>('/two-factor/login',{method:'POST',body:JSON.stringify({challengeId,challengeToken,code})})
    if(response.success&&response.token)this.setToken(response.token)
    return response
  }

  async register(userData: RegisterRequest): Promise<RegisterResponse> {
    try {
      const response = await this.makeRequest<RegisterResponse>('/User', {
        method: 'POST',
        body: JSON.stringify(userData),
      });

      const result = (response as { value?: typeof response }).value ?? response;
      if (result.success && result.token) this.setToken(result.token);
      return result;
    } catch (error) {
      console.error('Erro no cadastro:', error);
      throw error;
    }
  }

  async logout(): Promise<void> {
    const device='personal.v1.'+tokenSession(this.token)?.owner+'.device'
    if(localStorage.getItem(device)){
      try {
        const worker=await navigator.serviceWorker.getRegistration()
        await (await worker?.pushManager.getSubscription())?.unsubscribe()
        localStorage.removeItem(device)
      }catch{throw Error('Desative as notificações antes de sair.')}
    }
    try {
      await this.makeRequest('/user/logout', {
        method: 'POST',
      });
    } catch (error) {
      console.error('Erro no logout:', error);
    } finally {
      this.removeToken();
    }
  }

  async validateToken(): Promise<boolean> {
    if (!this.token) {
      return false;
    }

    try {
      await this.makeRequest('/user/validate', {
        method: 'GET',
      });
      return true;
    } catch (error) {
      this.removeToken();
      return false;
    }
  }

  setToken(token: string): void {
    this.token = token;
    localStorage.setItem('authToken', token);
  }

  getToken(): string | null {
    return this.token;
  }

  removeToken(): void {
    this.token = null;
    localStorage.removeItem('authToken');
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url;
  }

  async authenticatedRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    return this.makeRequest<T>(endpoint, options);
  }

  updateIncomeType(data: UpdateIncomeTypeRequest) {
    return this.makeRequest<void>('/Income', { method: 'PUT', body: JSON.stringify(data) });
  }

  deleteIncomeType(id: number) {
    return this.makeRequest<void>('/Income/' + id, { method: 'DELETE' });
  }

  updateUserIncome(id: number, data: UserIncomeRequest) {
    return this.makeRequest<void>('/User/userincome/' + id, { method: 'PUT', body: JSON.stringify(data) });
  }

  deleteUserIncome(id: number) {
    return this.makeRequest<void>('/User/userincome/' + id, { method: 'DELETE' });
  }

  async createIncomeType(incomeTypeData: IncomeTypeRequest): Promise<IncomeTypeResponse> {
    try {
      const response = await this.makeRequest<IncomeTypeResponse>('/income', {
        method: 'POST',
        body: JSON.stringify(incomeTypeData),
      });
      return response;
    } catch (error) {
      console.error('Erro ao criar tipo de renda:', error);
      throw error;
    }
  }

  async getIncomeTypes(): Promise<GetIncomeTypesResponse> {
    try {
      const response = await this.makeRequest<GetIncomeTypesResponse>('/Income', {
        method: 'GET',
      });
      return response;
    } catch (error) {
      console.error('Erro ao buscar tipos de renda:', error);
      throw error;
    }
  }

  async createUserIncome(incomeData: UserIncomeRequest): Promise<UserIncomeResponse> {
    try {
      const response = await this.makeRequest<UserIncomeResponse>('/User/userincome', {
        method: 'POST',
        body: JSON.stringify(incomeData),
      });
      return response;
    } catch (error) {
      console.error('Erro ao lançar renda do usuário:', error);
      throw error;
    }
  }

  async createExpenseCategory(categoryData: ExpenseCategoryRequest): Promise<ExpenseCategoryResponse> {
    try {
      const response = await this.makeRequest<ExpenseCategoryResponse>('/Category', {
        method: 'POST',
        body: JSON.stringify(categoryData),
      });
      return response;
    } catch (error) {
      console.error('Erro ao criar categoria de gasto:', error);
      throw error;
    }
  }

  async getExpenseCategories(): Promise<GetExpenseCategoriesResponse> {
    try {
      const response = await this.makeRequest<GetExpenseCategoriesResponse>('/Category', {
        method: 'GET',
      });
      return response;
    } catch (error) {
      console.error('Erro ao buscar categorias de gasto:', error);
      throw error;
    }
  }

  async deleteExpenseCategory(id: number): Promise<void> {
    try {
      await this.makeRequest<void>(`/Category/${id}`, {
        method: 'DELETE',
      });
    } catch (error) {
      console.error(`Erro ao excluir categoria ${id}:`, error);
      throw error;
    }
  }

  async updateExpenseCategory(categoryData: UpdateExpenseCategoryRequest): Promise<UpdateExpenseCategoryResponse> {
    try {
      const response = await this.makeRequest<UpdateExpenseCategoryResponse>('/Category', {
        method: 'PUT',
        body: JSON.stringify(categoryData),
      });
      return response;
    } catch (error) {
      console.error(`Erro ao atualizar categoria ${categoryData.id}:`, error);
      throw error;
    }
  }

  async syncExpense(owner: string, key: string, data: ExpenseRequest) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const receipt = await this.makeRequest<{requestId: string}>(`/OutGoing/sync/${owner}/${key}`, {
        method: 'POST', body: JSON.stringify(data), signal: controller.signal
      });
      if (receipt?.requestId !== key) throw new Error('Recibo inválido');
    } finally { clearTimeout(timeout); }
  }

  async createExpense(expenseData: ExpenseRequest): Promise<ExpenseResponse> {
    try {
      const response = await this.makeRequest<ExpenseResponse>('/OutGoing', {
        method: 'POST',
        body: JSON.stringify(expenseData),
      });
      return response;
    } catch (error) {
      console.error('Erro ao criar gasto:', error);
      throw error;
    }
  }

  async deleteExpense(id: number) { return this.makeRequest<unknown>(`/OutGoing/${id}`, { method: 'DELETE' }); }

  async getExpenses(dateString?: string): Promise<GetExpensesResponse> {
    try {
      let endpoint = '/OutGoing';
      if (dateString) {
        endpoint += `?date=${dateString}`;
      }
      return await this.makeRequest<GetExpensesResponse>(endpoint, { method: 'GET' });
    } catch (error) {
      console.error('Erro ao buscar gastos:', error);
      throw error;
    }
  }

  async getUserIncomes(dateString?: string): Promise<GetUserIncomesResponse> {
    try {
      let endpoint = '/User/UserIncome';
      if (dateString) {
        endpoint += `?date=${dateString}`;
      }
      return await this.makeRequest<GetUserIncomesResponse>(endpoint, { method: 'GET' });
    } catch (error) {
      console.error('Erro ao buscar rendas do usuário:', error);
      throw error;
    }
  }

  async getDebited(): Promise<GetDebitedResponse> {
    return this.makeRequest<GetDebitedResponse>('/Debited', { method: 'GET' });
  }

  async createDebited(data: DebitedRequest): Promise<void> {
    return this.makeRequest<void>('/Debited', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateDebited(id: number, data: DebitedRequest): Promise<void> {
    return this.makeRequest<void>(`/Debited/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteDebited(id: number): Promise<void> {
    return this.makeRequest<void>(`/Debited/${id}`, {
      method: 'DELETE',
    });
  }

  async getInvestmentsPerType(dateString?: string): Promise<GetInvestmentsPerTypeResponse> {
    try {
      let endpoint = '/dashboard/investmentpertype';
      if (dateString) {
        endpoint += `?date=${dateString}`;
      }
      return await this.makeRequest<GetInvestmentsPerTypeResponse>(endpoint, { method: 'GET' });
    } catch (error) {
      console.error('Erro ao buscar investimentos por tipo:', error);
      throw error;
    }
  }

  // MÉTODOS PARA TIPO DE INVESTIMENTO
  async getInvestmentTypes(): Promise<GetInvestmentTypesResponse> {
    return this.makeRequest<GetInvestmentTypesResponse>('/Investment/InvestmentType', { 
      method: 'GET' 
    });
  }

  async createInvestmentType(data: InvestmentTypeRequest): Promise<void> {
    return this.makeRequest<void>('/Investment/InvestmentType', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateInvestmentType(id: number, data: InvestmentTypeRequest): Promise<void> {
    return this.makeRequest<void>(`/Investment/InvestmentType/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteInvestmentType(id: number): Promise<void> {
    return this.makeRequest<void>(`/Investment/InvestmentType/${id}`, {
      method: 'DELETE',
    });
  }

  // MÉTODOS PARA LANÇAMENTO DE INVESTIMENTOS
  async getInvestments(): Promise<GetInvestmentsResponse> {
    return this.makeRequest<GetInvestmentsResponse>('/Investment', { method: 'GET' });
  }

  async createInvestment(data: InvestmentRequest): Promise<void> {
    return this.makeRequest<void>('/Investment', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateInvestment(id: number, data: InvestmentRequest): Promise<void> {
    return this.makeRequest<void>(`/Investment/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteInvestment(id: number): Promise<void> {
    return this.makeRequest<void>(`/Investment/${id}`, {
      method: 'DELETE',
    });
  }
}

const apiService = new ApiService();
export default apiService;
