"""Production PWA exercise. Run after npm run build, with Python Playwright Chromium installed."""
import os, tempfile, subprocess, socket, time, re
from playwright.sync_api import sync_playwright, expect

def test(pw,base):
    browser=getattr(pw,os.environ.get('ENGINE','chromium')).launch()
    ctx=browser.new_context(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
    page=ctx.new_page()
    page.set_default_timeout(8000)
    errors=[]
    overflow=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:(print('Dialog',d.message[:110]),d.accept()))
    page.on('console',lambda m:print('Console',m.text[:120]) if m.type=='error' else None)
    def btn(text):return page.get_by_role('button',name=text,exact=True).filter(visible=True).first
    def go(path):
        page.goto(base+path)
        page.wait_for_timeout(420)
        assert page.locator('body').inner_text().strip(), (path,errors)
    def add(name,amount):
        btn('Add Account').click()
        page.get_by_placeholder('e.g. Chase',exact=False).fill(name)
        page.get_by_placeholder('0.00',exact=True).filter(visible=True).first.fill(str(amount))
        btn('Create Account').click()
        page.wait_for_timeout(260)
    def accounts():
        return page.evaluate("""async()=>{const db=await new Promise(r=>{let q=indexedDB.open('folio-ledger');q.onsuccess=()=>r(q.result)});return await new Promise(r=>{let q=db.transaction('ledger').objectStore('ledger').get('current');q.onsuccess=()=>{const d=q.result.state.data;r(Object.fromEntries(JSON.parse(d.folio_accounts).map(a=>[a.name,a.balance])))}})}""")
    go('/settings#sync')
    expect(page.get_by_text('Folio v'+page.request.get(base+'/hub-manifest.json').json()['version'],exact=True)).to_be_visible()
    expect(page.locator('#sync')).to_be_visible()
    btn('Ask AI').click()
    expect(page.get_by_label('Your question')).to_be_visible()
    expect(btn('Send')).to_be_disabled()
    go('/accounts')
    add('Cashbox',500)
    add('Bankbook',1000)
    print(accounts(),errors)
    page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    ctx.set_offline(True)
    go('/')
    btn('Add transaction').click()
    page.locator('#tx-amount').fill('35+15')
    btn('Save Transaction').click()
    page.wait_for_timeout(350)
    assert accounts()=={'Cashbox':500,'Bankbook':950},accounts()
    btn('Add transaction').click()
    btn('transfer').click()
    page.locator('#tx-amount').fill('200')
    page.locator('#tx-to').select_option(index=1)
    btn('Save Transaction').click()
    page.wait_for_timeout(400)
    assert accounts()=={'Cashbox':700,'Bankbook':750},accounts()
    go('/transactions')
    page.locator('[title="Tap to edit"]').filter(has_text='200').first.click()
    expect(page.locator('#tx-amount')).to_have_value('200')
    page.locator('#tx-amount').fill('125')
    expect(page.locator('#tx-amount')).to_have_value('125')
    btn('Update Transaction').click()
    page.wait_for_timeout(330)
    assert accounts()=={'Cashbox':625,'Bankbook':825},accounts()
    print('Offline entry + transfer + edit OK')
    btn('Add transaction').click()
    page.get_by_text('Quick entry · Repeat or scan a receipt').click()
    image=page.evaluate("""()=>{let c=document.createElement('canvas');c.width=600;c.height=260;let x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,600,260);x.fillStyle='black';x.font='44px Arial';x.fillText('Fresh Market',30,70);x.fillText('Total 125.00',30,160);return c.toDataURL().split(',')[1]}""")
    import base64
    page.locator('details input[type=file]').filter(visible=False).first.set_input_files(dict(name='test.png',mimeType='image/png',buffer=base64.b64decode(image)))
    page.locator('details [role=status]').filter(has_text='Receipt attached').wait_for(timeout=20000)
    print('OCR',page.locator('#tx-amount').input_value(),page.locator('details [role=status]').all_inner_texts())
    assert page.locator('#tx-amount').input_value()=='125'
    btn('Save Transaction').click()
    page.wait_for_timeout(400)
    go('/transactions')
    page.locator('[title="Tap to edit"]').filter(has=page.locator('.lucide-paperclip')).first.click()
    expect(page.locator('#tx-amount')).to_have_value('125')
    page.locator('#tx-amount').fill('120')
    expect(page.locator('#tx-amount')).to_have_value('120')
    btn('Update Transaction').click()
    page.wait_for_timeout(400)
    assert page.evaluate('''async()=>{const db=await new Promise(r=>{let q=indexedDB.open('folio-ledger');q.onsuccess=()=>r(q.result)});return new Promise(r=>{let q=db.transaction('ledger').objectStore('ledger').get('current');q.onsuccess=()=>r(JSON.parse(q.result.state.data.folio_transactions).some(t=>t.amount===120&&t.attachments?.length===1))})}''')
    print('Receipt persisted through edit')
    go('/')
    assert page.locator('[data-home=recentTransactions] button svg').count() >= 3
    btn('Customize Home').click()
    btn('Compact').click()
    page.get_by_role('switch',name='Income',exact=True).click()
    btn('Move Accounts up').click()
    page.wait_for_timeout(300)
    go('/')
    assert page.locator('[data-home=kpiCards]').get_by_text('Income',exact=True).count()==0
    btn('Add transaction').click()
    page.locator('#tx-amount').fill('23')
    btn('Add category').click()
    page.locator('#cat-name').fill('Club')
    page.locator('[aria-label="Choose an icon"] button[aria-label="PiggyBank"]').click()
    btn('Create Category').click()
    btn('Club').locator('svg').first.wait_for()
    assert page.locator('#tx-amount').input_value()=='23'
    go('/accounts')
    for i in range(5):
        btn('Account layout').click()
        page.get_by_role('dialog').locator('button[aria-pressed]').nth(i).click()
        page.get_by_role('dialog').wait_for(state='hidden')
        page.wait_for_timeout(220)
    go('/reports')
    btn('Open report filters').click()
    btn('All People').wait_for()
    btn('Done').click()
    for i in range(6):
        item=page.locator('[aria-label="Available financial reports"] button').nth(i)
        item.click()
        assert item.get_attribute('aria-pressed')=='true'
        assert page.evaluate("document.documentElement.scrollWidth")<=360
    go('/settings#export')
    page.evaluate("""()=>{window.testShares=[];Object.defineProperties(navigator,{
        canShare:{value:()=>true}, share:{value:async({files})=>{testShares.push(files[0])}}})}""")
    import json, zipfile
    for fmt in ['JSON','ZIP','CSV']:
        btn(fmt).click()
        with page.expect_download() as ev:btn('Only download').click()
        assert ev.value.suggested_filename.endswith('.'+fmt.lower())
        assert page.evaluate('testShares.length')==0
        with page.expect_download() as ev:btn('Share').click()
        path=ev.value.path()
        expected=zipfile.ZipFile(path).read('folio.json') if fmt=='ZIP' else path.read_bytes()
        assert page.evaluate('testShares.length')==1
        shared=page.evaluate('testShares.pop().text()')
        assert shared==expected.decode()
        if fmt!='CSV':
            data=json.loads(shared)
            assert data['preferences']['folio_account_layout']=='"stacked"'
            assert 'folio_home_order' in data['preferences']
    print('Home, draft icons, account layouts, reports and exports OK')
    for width in [320,360,390,768,1024,1280]:
        page.set_viewport_size({'width':width,'height':810})
        for path in ['/','/transactions','/accounts','/settings','/budgets','/reports','/tools','/investments','/planner']:
            go(path)
            actual=page.evaluate('document.documentElement.scrollWidth')
            if actual>width+1: overflow.append((path,width,actual));print('Overflow',path,width,actual,page.evaluate('''[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>innerWidth+3&&e.offsetWidth&&!e.children.length).slice(0,3).map(e=>e.innerText?.slice(0,30))'''))
    if os.environ.get('ENGINE','chromium')=='chromium':
        ctx.set_offline(False)
        session=ctx.new_cdp_session(page)
        session.send('WebAuthn.enable')
        session.send('WebAuthn.addVirtualAuthenticator',dict(options=dict(protocol='ctap2',transport='internal',hasResidentKey=True,hasUserVerification=True,isUserVerified=True,automaticPresenceSimulation=True)))
        go('/settings')
        page.get_by_text('Sync & security', exact=True).click()
        btn('Enable device lock').click()
        btn('Lock now').click()
        btn('Unlock Folio').click()
        page.get_by_text('Sync & security', exact=True).click()
        btn('Disable device lock').click()
        btn('Enable device lock').wait_for()
        print('Virtual device verification passed')
    assert not errors,errors
    assert not overflow,overflow
    print('All route widths passed')
    browser.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
        with socket.socket() as s:
            s.bind(('127.0.0.1',0))
            port=str(s.getsockname()[1])
        base='http://localhost:'+port
        proc=subprocess.Popen(['node','server/folio.mjs','serve'],env=dict(os.environ,PORT=port,FOLIO_DIR=d,FOLIO_ORIGIN=base))
        try:
            time.sleep(.4)
            test(pw,base)
        finally:
            proc.terminate()
            proc.wait()
