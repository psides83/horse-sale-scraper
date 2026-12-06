import Dashboard from './dashboard';
import { loadSales } from '@/lib/sales';
export default function Page() {
 const {horses,events}=loadSales();
 return <Dashboard horses={horses} events={events}/>;
}
