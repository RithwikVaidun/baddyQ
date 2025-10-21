const rawAdminEmails = process.env.REACT_APP_ADMIN_EMAILS || '';

const adminEmails = rawAdminEmails
  .split(',')
  .map((entry) => entry.trim().toLowerCase())
  .filter(Boolean);

const adminEmailSet = new Set(adminEmails);

const isAdminEmail = (email) => {
  if (!email) {
    return false;
  }

  return adminEmailSet.has(email.trim().toLowerCase());
};

export { isAdminEmail, adminEmails };
