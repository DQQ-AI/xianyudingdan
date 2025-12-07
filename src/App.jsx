import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, Calendar, DollarSign, User, CheckCircle, Clock, AlertCircle, Search, Filter, Briefcase, ExternalLink, X, Users, LogOut, Loader2 } from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, serverTimestamp } from 'firebase/firestore';

// ---------------------------------------------------------
// 🔴 必填：请把下面的配置替换成你在 Firebase 获取到的内容
// ---------------------------------------------------------
const firebaseConfig = {
  apiKey: "AIzaSyCzDfONfJBQtqcO0fqRO9Jf_2Fx5JkuBqs",
  authDomain: "xianyuguanlixitong.firebaseapp.com",
  projectId: "xianyuguanlixitong",
  storageBucket: "xianyuguanlixitong.firebasestorage.app",
  messagingSenderId: "692895796124",
  appId: "1:692895796124:web:f9af741d45706c15d59659",
  measurementId: "G-9DD4JG845H"
};
// ---------------------------------------------------------

// 初始化 Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export default function OrderManager() {
  // --- 状态管理 ---
  const [user, setUser] = useState(null); 
  const [username, setUsername] = useState(localStorage.getItem('xianyu_username') || ''); 
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  // UI 状态
  const [showForm, setShowForm] = useState(false);
  const [showLogin, setShowLogin] = useState(!username);
  const [loginName, setLoginName] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  // 新订单表单
  const [newOrder, setNewOrder] = useState({
    title: '',
    amount: '',
    deadline: '',
    status: 'pending',
    type: 'self',
    note: ''
  });

  // --- 1. 认证与登录逻辑 ---
  useEffect(() => {
    // 简单匿名登录
    signInAnonymously(auth).catch((error) => {
      console.error("登录失败:", error);
      // alert("无法连接服务器，请检查 Firebase 配置");
    });

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsubscribe();
  }, []);

  // --- 2. 实时数据监听 ---
  useEffect(() => {
    if (!user) return;

    // 直接用根目录 orders
    const q = query(collection(db, 'orders'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedOrders = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setOrders(loadedOrders);
      setLoading(false);
    }, (error) => {
      console.error("数据同步失败:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // --- 业务逻辑方法 ---

  // 设置昵称
  const handleLogin = (e) => {
    e.preventDefault();
    if (!loginName.trim()) return;
    setUsername(loginName);
    localStorage.setItem('xianyu_username', loginName);
    setShowLogin(false);
  };

  const handleLogout = () => {
    localStorage.removeItem('xianyu_username');
    setUsername('');
    setShowLogin(true);
  };

  // 添加订单
  const handleAddOrder = async (e) => {
    e.preventDefault();
    if (!user || !newOrder.title || !newOrder.amount || !newOrder.deadline) return;

    try {
      await addDoc(collection(db, 'orders'), {
        ...newOrder,
        amount: parseFloat(newOrder.amount),
        createdBy: username,
        createdAt: serverTimestamp(),
        lastUpdated: serverTimestamp()
      });
      
      setNewOrder({ title: '', amount: '', deadline: '', status: 'pending', type: 'self', note: '' });
      setShowForm(false);
    } catch (err) {
      console.error(err);
      alert("添加失败，请检查网络");
    }
  };

  // 删除订单
  const confirmDelete = async () => {
    if (deleteConfirmId && user) {
      try {
        await deleteDoc(doc(db, 'orders', deleteConfirmId));
        setDeleteConfirmId(null);
      } catch (err) {
        console.error("删除失败", err);
      }
    }
  };

  // 切换状态
  const toggleStatus = async (order) => {
    if (!user) return;
    const newStatus = order.status === 'pending' ? 'completed' : 'pending';
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: newStatus,
        lastUpdated: serverTimestamp()
      });
    } catch (err) {
      console.error("状态更新失败", err);
    }
  };

  // --- 数据处理与统计 ---
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      const matchesSearch = (order.title || '').toLowerCase().includes(searchTerm.toLowerCase()) || (order.note || '').toLowerCase().includes(searchTerm.toLowerCase()) || (order.createdBy || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = filterStatus === 'all' || order.status === filterStatus;
      const matchesType = filterType === 'all' || order.type === filterType;
      return matchesSearch && matchesStatus && matchesType;
    }).sort((a, b) => {
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline) - new Date(b.deadline);
    });
  }, [orders, searchTerm, filterStatus, filterType]);

  const stats = useMemo(() => ({
    totalIncome: orders.reduce((sum, o) => sum + (o.status === 'completed' ? (Number(o.amount) || 0) : 0), 0),
    pendingIncome: orders.reduce((sum, o) => sum + (o.status === 'pending' ? (Number(o.amount) || 0) : 0), 0),
    pendingCount: orders.filter(o => o.status === 'pending').length,
    urgentCount: orders.filter(o => {
      if (o.status === 'completed' || !o.deadline) return false;
      const daysLeft = Math.ceil((new Date(o.deadline) - new Date()) / (1000 * 60 * 60 * 24));
      return daysLeft <= 2 && daysLeft >= -1;
    }).length
  }), [orders]);

  const getDaysLeft = (dateStr) => {
    if (!dateStr) return '无日期';
    const diff = new Date(dateStr) - new Date();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    if (days < 0) return '已超期';
    if (days === 0) return '今天截止';
    return `剩 ${days} 天`;
  };

  // --- 渲染部分 (这部分就是你刚才缺少的！) ---
  if (showLogin) {
    return (
      <div className="min-h-screen bg-yellow-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md border border-yellow-200">
          <div className="text-center mb-8">
            <div className="bg-yellow-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
              <Users className="w-8 h-8 text-yellow-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">闲鱼团队接单系统</h1>
            <p className="text-gray-500 mt-2">多人协作 · 实时同步</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">请告诉大家你是谁</label>
              <input
                type="text"
                required
                placeholder="例如：客服小美、老板"
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 outline-none"
                value={loginName}
                onChange={e => setLoginName(e.target.value)}
              />
            </div>
            <button type="submit" className="w-full bg-gray-900 text-white py-3 rounded-lg font-bold hover:bg-gray-800 transition-colors shadow-lg">
              进入系统
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-800 font-sans relative pb-10">
      <div className="bg-gray-900 text-white p-4 shadow-md sticky top-0 z-10">
        <div className="max-w-5xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="bg-yellow-400 p-1.5 rounded-lg text-gray-900">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight">团队接单</h1>
              <div className="text-xs text-gray-400 flex items-center gap-1">
                <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
                云端同步中
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
             <div className="hidden md:flex flex-col items-end mr-2">
                <span className="text-xs text-gray-400">当前操作员</span>
                <span className="font-bold text-yellow-400">{username}</span>
             </div>
             <button onClick={handleLogout} className="p-2 text-gray-400 hover:text-white" title="切换账号"><LogOut size={18} /></button>
             <button onClick={() => setShowForm(!showForm)} className="bg-yellow-400 text-gray-900 px-4 py-2 rounded-full font-bold flex items-center shadow-lg hover:bg-yellow-300 active:scale-95">
              {showForm ? '关闭' : '记一笔'} <Plus className="ml-1 h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto p-4 space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="text-gray-500 text-xs font-medium uppercase">已落袋 (已完成)</div>
            <div className="text-2xl font-bold text-green-600">¥{stats.totalIncome}</div>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="text-gray-500 text-xs font-medium uppercase">潜在收入 (进行中)</div>
            <div className="text-2xl font-bold text-yellow-600">¥{stats.pendingIncome}</div>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="text-gray-500 text-xs font-medium uppercase">积压订单</div>
            <div className="text-2xl font-bold text-gray-800">{stats.pendingCount} <span className="text-sm font-normal text-gray-400">单</span></div>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border border-red-50 relative overflow-hidden">
            <div className="absolute right-0 top-0 p-2 opacity-10"><AlertCircle size={48} className="text-red-500"/></div>
            <div className="text-red-500 text-xs font-medium uppercase">急单 (2天内)</div>
            <div className="text-2xl font-bold text-red-600">{stats.urgentCount} <span className="text-sm font-normal text-gray-400">单</span></div>
          </div>
        </div>

        {showForm && (
          <div className="bg-white p-6 rounded-xl shadow-lg border-2 border-yellow-400 animate-in fade-in slide-in-from-top-4 relative">
             <button onClick={() => setShowForm(false)} className="absolute right-4 top-4 text-gray-400 hover:text-gray-600"><X size={20}/></button>
            <h2 className="font-bold text-lg mb-4 flex items-center"><Plus className="w-5 h-5 mr-2 text-yellow-600" /> 录入新订单</h2>
            <form onSubmit={handleAddOrder} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">订单内容/标题 <span className="text-red-500">*</span></label>
                <input type="text" required placeholder="例如：大二C++课程设计" className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 outline-none" value={newOrder.title} onChange={e => setNewOrder({...newOrder, title: e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">金额 (¥) <span className="text-red-500">*</span></label>
                  <input type="number" required placeholder="0" className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 outline-none" value={newOrder.amount} onChange={e => setNewOrder({...newOrder, amount: e.target.value})} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">截止日期 (DDL) <span className="text-red-500">*</span></label>
                  <input type="date" required className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 outline-none" value={newOrder.deadline} onChange={e => setNewOrder({...newOrder, deadline: e.target.value})} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                 <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">类型</label>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setNewOrder({...newOrder, type: 'self'})} className={`flex-1 py-2 rounded-lg border ${newOrder.type === 'self' ? 'bg-blue-50 border-blue-500 text-blue-700 font-bold' : 'border-gray-200 text-gray-500'}`}>自写</button>
                    <button type="button" onClick={() => setNewOrder({...newOrder, type: 'outsourced'})} className={`flex-1 py-2 rounded-lg border ${newOrder.type === 'outsourced' ? 'bg-purple-50 border-purple-500 text-purple-700 font-bold' : 'border-gray-200 text-gray-500'}`}>外包</button>
                  </div>
                </div>
                <div>
                   <label className="block text-sm font-medium text-gray-700 mb-1">状态</label>
                   <select className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 outline-none" value={newOrder.status} onChange={e => setNewOrder({...newOrder, status: e.target.value})}>
                     <option value="pending">进行中</option>
                     <option value="completed">已完成</option>
                   </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
                <textarea placeholder="备注..." className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 outline-none h-20" value={newOrder.note} onChange={e => setNewOrder({...newOrder, note: e.target.value})} />
              </div>
              <button type="submit" className="w-full bg-gray-900 text-white py-3 rounded-lg font-bold hover:bg-gray-800 transition-colors shadow-md">确认录入</button>
            </form>
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-4 justify-between items-center bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
          <div className="relative w-full md:w-1/3">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <input type="text" placeholder="搜索订单..." className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-yellow-400" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
          </div>
          <div className="flex gap-2">
             <div className="flex bg-gray-100 p-1 rounded-lg">
                <button onClick={() => setFilterStatus('all')} className={`px-3 py-1 text-sm rounded-md ${filterStatus === 'all' ? 'bg-white shadow font-bold' : 'text-gray-500'}`}>全部</button>
                <button onClick={() => setFilterStatus('pending')} className={`px-3 py-1 text-sm rounded-md ${filterStatus === 'pending' ? 'bg-white shadow font-bold' : 'text-gray-500'}`}>进行中</button>
                <button onClick={() => setFilterStatus('completed')} className={`px-3 py-1 text-sm rounded-md ${filterStatus === 'completed' ? 'bg-white shadow font-bold' : 'text-gray-500'}`}>已完成</button>
             </div>
          </div>
        </div>

        <div className="space-y-3">
          {loading ? (
             <div className="flex justify-center items-center py-20 text-gray-400"><Loader2 className="animate-spin mr-2"/> 加载中...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="text-center py-10 text-gray-400 border-2 border-dashed border-gray-200 rounded-xl"><p>暂无订单</p></div>
          ) : (
            filteredOrders.map(order => {
              const daysLeftStr = getDaysLeft(order.deadline);
              const isUrgent = order.status === 'pending' && (daysLeftStr.includes('剩 0') || daysLeftStr.includes('剩 1') || daysLeftStr.includes('剩 2') || daysLeftStr === '今天截止' || daysLeftStr === '已超期');
              return (
                <div key={order.id} className={`bg-white rounded-xl p-4 shadow-sm border ${order.status === 'completed' ? 'opacity-75' : isUrgent ? 'border-red-300 ring-1 ring-red-50' : 'border-gray-100'}`}>
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        {order.type === 'self' ? <span className="bg-blue-50 text-blue-700 text-xs px-2 py-0.5 rounded border border-blue-100 font-bold">自写</span> : <span className="bg-purple-50 text-purple-700 text-xs px-2 py-0.5 rounded border border-purple-100 font-bold flex items-center gap-1"><ExternalLink size={10}/> 外包</span>}
                        <h3 className={`font-bold text-lg ${order.status === 'completed' ? 'line-through text-gray-400' : 'text-gray-900'}`}>{order.title}</h3>
                      </div>
                      <div className="flex flex-wrap gap-4 text-sm text-gray-500 mt-2">
                        <div className={`flex items-center ${isUrgent && order.status !== 'completed' ? 'text-red-600 font-bold' : ''}`}><Clock className="w-4 h-4 mr-1" />{order.deadline} ({daysLeftStr})</div>
                        <div className="flex items-center text-gray-700 font-medium"><DollarSign className="w-4 h-4 mr-1 text-yellow-500" />{order.amount}</div>
                        {order.createdBy && <div className="flex items-center text-gray-400 text-xs bg-gray-100 px-2 py-0.5 rounded-full"><User className="w-3 h-3 mr-1" />{order.createdBy}</div>}
                      </div>
                      {order.note && <div className="mt-3 text-sm bg-gray-50 p-2 rounded text-gray-600"><span className="font-bold text-xs text-gray-400 block mb-1">备注:</span>{order.note}</div>}
                    </div>
                    <div className="flex flex-col items-end gap-2 ml-4">
                      <button onClick={() => toggleStatus(order)} className={`flex items-center px-3 py-1.5 rounded-lg text-sm font-bold w-24 justify-center ${order.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{order.status === 'completed' ? <><CheckCircle className="w-4 h-4 mr-1" /> 已完</> : '进行中'}</button>
                      <button onClick={() => setDeleteConfirmId(order.id)} className="p-2 text-gray-300 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {deleteConfirmId && (
          <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-xl shadow-2xl max-w-sm w-full mx-4">
              <h3 className="font-bold text-lg text-red-600 mb-2">确认删除？</h3>
              <p className="text-gray-600 mb-6">删除后无法恢复。</p>
              <div className="flex gap-3 justify-end">
                <button onClick={() => setDeleteConfirmId(null)} className="px-4 py-2 rounded-lg bg-gray-100">取消</button>
                <button onClick={confirmDelete} className="px-4 py-2 rounded-lg bg-red-500 text-white font-bold">确认删除</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}