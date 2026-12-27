import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ParserPage } from './pages/ParserPage';
import { OrdersPage } from './pages/OrdersPage';
import { SettingsPage } from './pages/SettingsPage';
import { StickersPage } from './pages/StickersPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { PriceControlPage } from './pages/PriceControlPage';
import { PricesPage } from './pages/PricesPage';
import { StockSyncPage } from './pages/StockSyncPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Navigate to="/parser" replace />} />
        <Route path="/parser" element={<ParserPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/stickers" element={<StickersPage />} />
        <Route path="/reviews" element={<ReviewsPage />} />
        <Route path="/price-control" element={<PriceControlPage />} />
        <Route path="/prices" element={<PricesPage />} />
        <Route path="/stock-sync" element={<StockSyncPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
