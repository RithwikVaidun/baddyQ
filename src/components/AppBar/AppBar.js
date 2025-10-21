import React from 'react';
import './AppBar.css';
import { useAuth } from '../../context/AuthContext';
import { isAdminEmail } from '../../config/adminConfig';

const AppBar = () => {
  const { user, loading, error, signIn, signOut, isConfigured, missingConfig } =
    useAuth();

  const showConfigWarning = !isConfigured;
  const buttonDisabled = loading || showConfigWarning;

  return (
    <div className="app-bar">
      <h1 className="app-bar__brand">Badminton Queue</h1>
      <div className="app-bar__actions">
        {showConfigWarning ? (
          <div className="app-bar__status" role="status">
            <span>Configure Firebase env variables to enable sign-in.</span>
            {missingConfig.length > 0 && (
              <code className="app-bar__code">{missingConfig.join(", ")}</code>
            )}
          </div>
        ) : user ? (
          <div className="app-bar__user">
            {user.photoURL ? (
              <img
                className="app-bar__avatar"
                src={user.photoURL}
                alt={user.displayName || "Signed in user"}
                referrerPolicy="no-referrer"
              />
            ) : null}
            <div className="app-bar__user-details">
              <span className="app-bar__user-name">
                {(() => {
                  const baseName = user.displayName || user.email || 'Signed in';
                  const showAdminBadge =
                    user.email && isAdminEmail(user.email);
                  return showAdminBadge ? `${baseName} (admin)` : baseName;
                })()}
              </span>
              {user.email ? (
                <span className="app-bar__user-email">{user.email}</span>
              ) : null}
            </div>
            <button
              type="button"
              className="app-bar__button app-bar__button--secondary"
              onClick={signOut}
              disabled={loading}
            >
              Sign out
            </button>
          </div>
        ) : (
          <div className="app-bar__cta">
            <button
              type="button"
              className="app-bar__button"
              onClick={signIn}
              disabled={buttonDisabled}
            >
              {loading ? "Signing in…" : "Sign in with Google"}
            </button>
            {error ? (
              <span className="app-bar__error" role="alert">
                {error.message}
              </span>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};

export default AppBar;
