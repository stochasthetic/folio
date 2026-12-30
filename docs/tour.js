const screens = [
  ['reports', document.querySelector('#caption').textContent],
  ['transactions', 'Find a coffee purchase by amount, merchant or note. Open the entry to correct it or attach a receipt.'],
  ['budgets', '₹4,650 spent on groceries leaves ₹1,350 for the rest of the month. Set a limit for each category you want to watch.'],
  ['accounts', 'See cash, savings and everyday accounts together. Move money between them without counting the transfer as spending.'],
  ['home', 'Check net worth and monthly cash flow, then see how much room is left in your budgets.']
]
const buttons = document.querySelectorAll('#choices button')
const preview = document.querySelector('picture img')
const mobile = matchMedia('(max-width:650px)')
let current = 0
function update() {
  const [file, caption] = screens[current]
  buttons.forEach((button,i) => button.setAttribute('aria-pressed', i === current))
  document.querySelector('#caption').textContent = caption
  document.querySelector('source').srcset = file + '-m.webp'
  preview.src = file + '.webp'
  preview.alt = 'Folio ' + buttons[current].textContent + ' with fictional data'
  document.querySelector('#zoom').href = document.querySelector('#full').href = file + (mobile.matches ? '-m' : '') + '.webp'
}
buttons.forEach((button,i) => button.onclick = () => { current = i; update() })
mobile.onchange = update
update()
document.querySelector('#copy').onclick = async () => {
  const prompt = document.querySelector('#prompt')
  const status = document.querySelector('#message')
  try {
    await navigator.clipboard.writeText(prompt.textContent)
    status.textContent = 'Copied'
  } catch {
    prompt.parentElement.open = true
    window.getSelection().selectAllChildren(prompt)
    status.textContent = 'Copy the selected text below.'
  }
}
