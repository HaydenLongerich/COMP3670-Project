import { useContext } from 'react';
import { LoginPanelContext } from '../login';

export default function LoginRequired() {
  const loginPanel = useContext(LoginPanelContext);
  return (
    <div className="page narrow">
      <div className="panel login-panel">{loginPanel}</div>
    </div>
  );
}
