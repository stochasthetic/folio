"""Isolated Chromium sync integration test. Run from the repo with Playwright Python."""
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import Popen, run, PIPE
import socket
import os
from playwright.sync_api import sync_playwright

with TemporaryDirectory() as tmp, socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
    sock.close()
    origin = f'http://127.0.0.1:{port}'
    env = dict(os.environ, FOLIO_DIR=tmp, FOLIO_ORIGIN=origin)
    run(['node', '--input-type=module', '-e', """
        import { build } from 'vite'
        await build({configFile:false, logLevel:'error', build:{
          lib:{entry:'src/lib/sync/index.ts', formats:['es'],fileName:()=> 'ledger.js'}, outDir:process.env.FOLIO_DIR,
          emptyOutDir:false, minify:false,
        }})
    """], env=env, check=True)
    proc = Popen(['node','--input-type=module','-e', """
        import { server, open, issuePairing } from './server/folio.mjs'
        const db = open(process.env.FOLIO_DIR)
        const app = server(db, process.env.FOLIO_ORIGIN)
        app.listen(Number(new URL(process.env.FOLIO_ORIGIN).port),'127.0.0.1', () => {
          for (let i=0;i<2;i++) process.stdout.write(issuePairing(db)+'\\n')
        })
    """], env=env, stdout=PIPE)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            def device():
                context = browser.new_context()
                page = context.new_page()
                page.route(origin+'/test', lambda route: route.fulfill(content_type='text/html',body='<title>Test</title>'))
                page.route(origin+'/ledger.js', lambda route: route.fulfill(content_type='text/javascript',path=Path(tmp)/'ledger.js'))
                page.goto(origin+'/test')
                return page
            def init(page):
                page.evaluate("async()=>{window.s=await import('/ledger.js');await s.initLedger()}")
            def pair(page):
                page.evaluate('code=>s.pair(code)', proc.stdout.readline().decode().strip())
                assert page.evaluate('s.syncInfo().linked && !s.syncInfo().notice && !s.syncInfo().conflict')
            first = device()
            first.evaluate("""localStorage.setItem('folio_accounts', JSON.stringify([{id:'bank',balance:100}]))""")
            init(first)
            assert first.evaluate("localStorage.getItem('folio_accounts')===null")
            pair(first)
            second = device()
            init(second)
            second.evaluate("s.ledger.setItem('folio_theme','obsidian')")
            pair(second)
            assert second.evaluate("JSON.parse(s.ledger.getItem('folio_accounts'))[0].balance") == 100
            first.context.set_offline(True)
            def edit(page, key):
                page.evaluate("""async id=>{
                  s.ledger.setItem('folio_transactions',JSON.stringify([{id,type:'expense',amount:5,accountId:'bank'}]))
                  s.ledger.setItem('folio_accounts',JSON.stringify([{id:'bank',balance:95}]))
                  await s.flushLedger()
                }""", key)
            edit(first, 'a')
            edit(second, 'b')
            second.evaluate("()=>s.syncNow()")
            first.context.set_offline(False)
            first.wait_for_function("s.syncInfo().online")
            first.evaluate("()=>s.syncNow()")
            first.wait_for_function("!s.syncInfo().dirty && !s.syncInfo().busy", timeout=5000)
            second.evaluate("()=>s.syncNow()")
            assert second.evaluate("JSON.parse(s.ledger.getItem('folio_accounts'))[0].balance") == 90
            first.reload()
            init(first)
            assert first.evaluate("JSON.parse(s.ledger.getItem('folio_transactions')).length") == 2
            first.evaluate("()=>s.backupNow()")
            assert len(first.evaluate("()=>s.listBackups()")) >= 2
            first.evaluate("()=>s.restoreBackup(1)")
            assert first.evaluate("JSON.parse(s.ledger.getItem('folio_accounts'))[0].balance") == 100
            second.evaluate("()=>s.syncNow()")
            assert second.evaluate("JSON.parse(s.ledger.getItem('folio_accounts'))[0].balance") == 100
            browser.close()
            print('PASS: local upgrade, pairing, offline concurrent transactions, refresh, backup and restore on two clients')
    finally:
        proc.terminate()
        proc.wait()
