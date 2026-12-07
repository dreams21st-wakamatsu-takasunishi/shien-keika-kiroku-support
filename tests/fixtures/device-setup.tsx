import { createRoot } from 'react-dom/client';
import { AuthScreen } from '../../src/components/AuthScreen';
import { FacilityDeviceSetup } from '../../src/components/FacilityDeviceSetup';
import { DisplayThemeProvider } from '../../src/components/DisplayTheme';
import type { CurrentFacilityDevice } from '../../src/services/facilityDeviceSetup';
import '../../src/index.css';

const scenario = new URLSearchParams(location.search).get('scenario');
let device: CurrentFacilityDevice = scenario === 'existing' || scenario === 'became-personal'
  ? { kind: 'personal', status: 'approved', label: '架空のスマホ' }
  : { kind: 'unregistered' };
let checks = 0;

createRoot(document.getElementById('root')!).render(<DisplayThemeProvider>{scenario === 'login'
  ? <AuthScreen onUnifiedSignIn={async () => ({ error: Error('この端末は管理者または児発管の承認待ちです。承認後にもう一度ログインしてください。') })}
      onQrSignIn={async () => ({ error: Error('試験用。QR通信は行いません。') })} />
  : <main className="mx-auto max-w-xl p-4"><p className="mb-2">架空データの端末登録確認</p><FacilityDeviceSetup
      loadDevice={async () => {
        checks++;
        if (scenario === 'retry' && checks === 1) throw Error('fixture timeout');
        if (scenario === 'became-personal' && checks === 1) return { kind: 'unregistered' };
        return device;
      }}
      registerDevice={async (label) => {
        if (device.kind !== 'unregistered') throw Error('fixture: registered device must not be overwritten');
        device = { kind: 'facility_shared', status: 'approved', label };
        return 'fixture-device';
      }} /></main>}
</DisplayThemeProvider>);
