import { useContext } from 'react';
import { LoginPanelContext } from '../login';

// Shown instead of Play, Chat and Friends while logged out. The login form is right here, so
// you stay on the page you wanted: once you log in, it simply appears.
export default function LoginRequired() {
  const loginPanel = useContext(LoginPanelContext);
  return (
    <div className="page narrow">
      <div className="panel login-panel">{loginPanel}</div>
    </div>
  );
}
