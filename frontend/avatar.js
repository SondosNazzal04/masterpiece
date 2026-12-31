// The account ID keeps the color stable across sessions and display-name changes.
// Golden-angle spacing separates the hues of consecutively created accounts.
export function avatarStyle(accountId) {
  const hue = (Number(accountId) * 137.507764) % 360
  return { backgroundColor: `hsl(${hue} 49% 33%)`, color: '#fff' }
}
