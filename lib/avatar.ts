const AVATAR_COLORS = ['#5b6ef5', '#ff4d94', '#ff9f43', '#2ecc71', '#9944ff', '#00b8d9', '#f0932b'];

export function getInitials(name: string): string {
  const parts = name.split(/[._\s]+/).filter(Boolean);

  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function getAvatarColor(name: string): string {
  const hash = name.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
