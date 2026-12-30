"""Exercise interactive approvals against an isolated synthetic ledger only."""
import os, tempfile, subprocess, json, pty, select
with tempfile.TemporaryDirectory() as d:
    env=dict(os.environ,FOLIO_DIR=d)
    subprocess.run(['node','--input-type=module','-e',"""
      import {open,save} from './server/folio.mjs'
      save(open(process.env.FOLIO_DIR),'',{folio_accounts:JSON.stringify([{id:'a',balance:100,currency:'INR',type:'bank'}]),folio_categories:JSON.stringify([{id:'c',type:'expense'}]),folio_transactions:'[]'})
    """],env=env,check=True)
    def state():
        data=json.loads(subprocess.check_output(['node','server/folio.mjs','export'],env=env))['data']
        return json.loads(data['folio_accounts'])[0]['balance'],json.loads(data['folio_transactions'])
    def approve(command,id):
        master,slave=pty.openpty()
        import termios
        termios.tcsetwinsize(slave,(32,120))
        try:
            with subprocess.Popen(['node','server/mcp.mjs',command,id],env=env,stdin=slave,stdout=slave) as proc:
                prompt=b''
                while b'to confirm:' not in prompt:
                    if not select.select([master],[],[],3)[0]:
                        proc.kill()
                        raise RuntimeError(repr(prompt[-130:]))
                    prompt+=os.read(master,2048)
                os.write(master,(command+' '+id[-6:]+'\n').encode())
                try: assert proc.wait(timeout=4)==0
                except subprocess.TimeoutExpired:
                    if select.select([master],[],[],.1)[0]: print(os.read(master,1024))
                    proc.kill()
                    raise
        finally:
            os.close(master)
            os.close(slave)
    def propose(action,**args):
        message=dict(jsonrpc='2.0',id=1,method='tools/call',params=dict(name='propose_'+action,arguments=args))
        response=subprocess.check_output(['node','server/mcp.mjs','serve','--allow-proposals'],env=env,input=(json.dumps(message)+'\n').encode())
        return json.loads(json.loads(response)['result']['content'][0]['text'])['id']
    proposal=propose('create',amount=10,categoryId='c',accountId='a',date='2026-12-28')
    assert state()==(100,[])
    approve('approve',proposal)
    amount,rows=state()
    assert amount==90 and len(rows)==1
    id=rows[0]['id']
    approve('approve',propose('edit',id=id,amount=20))
    assert state()[0]==80
    deletion=propose('delete',id=id)
    approve('approve',deletion)
    assert state()==(100,[])
    approve('undo',deletion)
    assert state()[0]==80 and state()[1][0]['id']==id
    print('PASS: synthetic MCP create, edit, delete, undo and balance checks')
