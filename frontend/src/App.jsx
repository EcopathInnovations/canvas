import { NavLink, Route, Routes } from 'react-router-dom';
import Overview from './pages/Overview.jsx';
import Summary from './pages/Summary.jsx';
import Clients from './pages/Clients.jsx';
import ClientDetail from './pages/ClientDetail.jsx';
import Orders from './pages/Orders.jsx';
import Purchases from './pages/Purchases.jsx';
import VendorDetail from './pages/VendorDetail.jsx';
import Expenses from './pages/Expenses.jsx';
import MonthlyReport from './pages/MonthlyReport.jsx';
import SiteWork from './pages/SiteWork.jsx';
import DocDetail from './pages/DocDetail.jsx';

const tabs = [
  ['/', 'Overview'],
  ['/summary', 'Summary'],
  ['/clients', 'Clients & projects'],
  ['/orders', 'Orders & invoices'],
  ['/purchases', 'Purchases & vendors'],
  ['/expenses', 'Expenses'],
  ['/monthly', 'Monthly Report'],
  ['/site', 'Site work'],
];

export default function App() {
  return (
    <>
      <header>
        <div className="brand">
          <img src="/logo.png" alt="" width="38" height="38" />
          <div>
            <h1>ECOPATH</h1>
            <small>Founders' dashboard</small>
          </div>
        </div>
        <nav>
          {tabs.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/'}>{label}</NavLink>
          ))}
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/summary" element={<Summary />} />
          <Route path="/clients" element={<Clients />} />
          <Route path="/clients/:id" element={<ClientDetail />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/purchases" element={<Purchases />} />
          <Route path="/vendors/:id" element={<VendorDetail />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/monthly" element={<MonthlyReport />} />
          <Route path="/site" element={<SiteWork />} />
          <Route path="/docs/:type/:id" element={<DocDetail />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </>
  );
}
