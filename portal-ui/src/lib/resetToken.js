const TOKEN_PATTERN = /^[A-Za-z0-9._-]{1,2048}$/;

export function takeResetToken(location = window.location, history = window.history) {
  const url = new URL(location.href);
  const token = url.searchParams.get('resetToken') || url.searchParams.get('token') || '';
  url.searchParams.delete('resetToken');
  url.searchParams.delete('token');
  history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  return TOKEN_PATTERN.test(token) ? token : '';
}
