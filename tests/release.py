"""Browser exercise using a temporary ledger, synthetic transactions and a mock AI answer."""
import json, os, socket, subprocess, tempfile, time
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
    with socket.socket() as s:
        s.bind(('127.0.0.1',0))
        port=str(s.getsockname()[1])
    base='http://127.0.0.1:'+port
    env=dict(os.environ,PORT=port,FOLIO_DIR=d,FOLIO_ORIGIN=base,FOLIO_OLLAMA_MODEL='test',FOLIO_OLLAMA_MODELS='test,second')
    seed="""
    import {open,save,issuePairing} from './server/folio.mjs'
    const db=open(process.env.FOLIO_DIR)
    save(db,'',{folio_accounts:JSON.stringify([{id:'a',type:'cash',name:'Cash',currency:'INR',balance:100}]),folio_default_currency:'INR',
      folio_categories:JSON.stringify([{id:'c',name:'Food',type:'expense'}]),
      folio_transactions:JSON.stringify([{id:'tx',date:'2026-01-01',amount:25,type:'expense',categoryId:'c',note:'Sample Cafe',tags:[],accountId:'a',currency:'INR'}])})
    process.stdout.write(issuePairing(db))
    """
    code=subprocess.check_output(['node','--input-type=module','-e',seed],env=env).decode()
    proc=subprocess.Popen(['node','server/folio.mjs','serve'],env=env)
    try:
        time.sleep(.35)
        browser=pw.chromium.launch()
        ctx=browser.new_context(viewport={'width':360,'height':800})
        page=ctx.new_page()
        page.set_default_timeout(6000)
        def btn(name):
            return page.get_by_role('button',name=name,exact=True).filter(visible=True).first
        page.goto(base+'/settings#sync')
        page.get_by_label('One-time pairing code').fill(code)
        btn('Pair device').click()
        page.locator('#sync').get_by_text('Synced',exact=False).first.wait_for()
        page.wait_for_timeout(650)
        page.goto(base+'/')
        page.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        sent=[]
        def mock(route):
            sent.append(route.request.post_data_json)
            route.fulfill(json={'answer':'Synthetic response'})
        page.route('**/api/folio/ask',mock)
        btn('Ask AI').click()
        page.get_by_label('Your question').fill('How much did I spend at Sample Cafe in January 2026?')
        btn('Send').click()
        page.get_by_text('Spent ₹25',exact=False).wait_for()
        assert not sent
        page.get_by_label('Your question').fill('What about last year?')
        btn('Send').click()
        page.get_by_text('sample cafe · ',exact=False).last.wait_for()
        page.get_by_label('Your question').fill('Suggest how to reduce spending in January 2026')
        btn('Send').click()
        page.get_by_text('Synthetic response',exact=False).wait_for()
        assert sent[0]['model']=='test' and 'cafe' not in str(sent).lower()
        assert json.loads(sent[0]['summary'])['expenses']==25
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('PASS: chat, date range, merchant filter, aggregate-only payload')
        page.goto(base+'/')
        page.wait_for_timeout(700)
        assert page.evaluate('!!navigator.serviceWorker.controller')
        def count():
            return len(json.loads(ctx.request.get(base+'/api/folio/state',headers={'X-Folio':'1'}).json()['data']['folio_transactions']))
        btn('Add transaction').click()
        page.locator('#tx-amount').fill('5')
        # Block page uploads. Only a service worker can deliver this entry after close.
        page.route('**/api/folio/state',lambda r:r.abort())
        btn('Save Transaction').click()
        page.get_by_text('Saved locally · Sync pending',exact=True).wait_for()
        page.close()
        for _ in range(30):
            if count()==2: break
            time.sleep(.2)
        assert count()==2,'Background upload did not run'
        print('PASS: Chromium background upload after page close')
        page=ctx.new_page()
        page.goto(base+'/settings#sync')
        page.wait_for_timeout(1800)
        assert count()==2 and 'Synced' in page.locator('#sync').inner_text()
        print('PASS: no duplicate on reopen')
        browser.close()
    finally:
        proc.terminate()
        proc.wait()
