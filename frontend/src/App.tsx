import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RouteAnalysisProvider } from './hooks/useRouteAnalysis';
import { AppLayout } from './layouts/AppLayout';
import { OverviewPage } from './pages/OverviewPage';
import { PlanRoutePage } from './pages/PlanRoutePage';
import { RouteAnalysisPage } from './pages/RouteAnalysisPage';
import { WeatherIntelPage } from './pages/WeatherIntelPage';
import { AboutPage } from './pages/AboutPage';

export default function App() {
  return (
    <RouteAnalysisProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/plan" element={<PlanRoutePage />} />
            <Route path="/analysis" element={<RouteAnalysisPage />} />
            <Route path="/weather" element={<WeatherIntelPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </RouteAnalysisProvider>
  );
}
