import { APP_NAME } from './config';

export default function App() {
  return (
    <main style={{ padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1>{APP_NAME}</h1>
      <p>Ledger engine ready. UI is being connected.</p>
    </main>
  );
}
