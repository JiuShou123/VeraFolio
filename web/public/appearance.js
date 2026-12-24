// Resolve the saved preference before the first stylesheet can paint.
{
  const system = matchMedia('(prefers-color-scheme: dark)')
  const root = document.documentElement.dataset
  function apply() {
    root.theme = root.themeChoice === 'system' ? (system.matches ? 'dark' : 'light') : root.themeChoice
  }
  function choose(choice) {
    if (!['system', 'light', 'dark', 'cream', 'snow', 'glass'].includes(choice)) throw new Error('Invalid theme: ' + choice)
    root.themeChoice = choice
    apply()
  }
  try {
    choose(localStorage.getItem('verafolio.theme') ?? localStorage.getItem('openmind.theme') ?? 'light')
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
    choose('light')
  }
  system.addEventListener('change', apply)
  window.addEventListener('verafolio:theme', event => choose(event.detail))
}
