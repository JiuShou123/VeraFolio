import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link2 } from 'lucide-react'
import { request } from './api'
import { useLanguage } from './language'
import { server, storageUnavailable } from './storage'
import { destination, type LinkedSource, type Scheduled } from './sources'

export function useSourceUpdates() {
  const client = useQueryClient()
  const startup = useRef(true)
  useQuery({
    queryKey:['source-updates'], enabled:!server && !storageUnavailable, networkMode:'online',
    refetchInterval:60000, refetchIntervalInBackground:true, refetchOnWindowFocus:'always',
    queryFn:async ()=>{
      const {localRequest} = await import('./localVault')
      const due = await localRequest<Scheduled[]>('/sources/due','GET',{startup:startup.current})
      startup.current = false
      for (const {space_id:space,id,url} of due) {
        const result = await localRequest<LinkedSource | undefined>('/'+space+'/sources','POST',{url,approved:url,scheduled:id})
        if (result) await Promise.all(['space','documents','study','memory','planning'].map(key=>
          client.invalidateQueries({queryKey:[key,space]})))
        else await client.invalidateQueries({queryKey:['documents',space,'linked']})
      }
      return due.length
    },
  })
}

export function LinkedSources({ space, refresh }: {space:string; refresh:()=>Promise<void>}) {
  const { t,ui } = useLanguage()
  const [open,setOpen] = useState(false)
  const [input,setInput] = useState('')
  const url = input.trim()
  const endpoint = destination(url)
  const path = '/'+space+'/sources'
  const sources = useQuery({
    queryKey:['documents',space,'linked'], enabled:open, gcTime:0, networkMode:'always',
    queryFn:()=>request<LinkedSource[]>(path),
  })
  const update = useMutation({
    networkMode:'always',gcTime:0,
    mutationFn:async (action:{url:string}|{unlink:string})=>{
      if ('unlink' in action) await request(path+'/'+action.unlink,'DELETE')
      else {
        await request(path,'POST',{url:action.url,approved:action.url})
        if (action.url===url) setInput('')
        await refresh()
      }
    },
    onSettled:()=>sources.refetch(),
  })
  const canAdd = !!endpoint && sources.isSuccess && !sources.data.some(link=>link.url===url)
  const name = t('关联公开资料','Link public sources')
  return <details className="vf-linked" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary title={name} aria-label={name}><Link2 size={16} aria-hidden />{open && name}</summary>
    {open && <fieldset disabled={update.isPending} className="grid gap-3">
      <form className="grid gap-2" onSubmit={event=>{
        event.preventDefault()
        if (canAdd) update.mutate({url})
      }}>
        <label>{t('仓库或文档站地址','Repository or documentation URL')}
          <input type="url" required maxLength={500} value={input} placeholder="https://"
            onChange={event=>{setInput(event.target.value);update.reset()}}/>
        </label>
        <p className="om-muted-note">{t('填写公开 GitHub 仓库或文档页的 HTTPS 地址，不含密码或参数。最多读取 40 个 Markdown 文件或同一目录下的网页。',
          'Use a public GitHub repository or documentation page over HTTPS without credentials or parameters. Read up to 40 Markdown files or pages under the same directory.')}</p>
        {endpoint && <div className="source-preview">
          <strong>{t('仅访问','Contact only')} {endpoint}</strong>
          <p>{server ? t('由服务器每日检查','Checked daily on the server') :
            t('本机打开应用时每日检查，需网站允许跨域读取','Checked daily while the app is open. The site must allow cross-origin reads.')}</p>
        </div>}
        <button disabled={!canAdd}>{t('允许每天同步','Allow daily sync')}</button>
      </form>
      {update.isPending && <p role="status">{t('正在核对来源…','Checking the source…')}</p>}
      {(update.error || sources.error) && <p role="alert">
        {t('未能完成。请检查公开地址、访问权限和本地索引设置，结束练习后重试。','Check access, the public address and the local index. Finish practice before retrying.')}
      </p>}
      {sources.data?.map(link=><section key={link.id} className="grid gap-1">
        <strong>{link.url}</strong>
        <p>{t('已关联 '+link.count+' 份资料','Linked documents · '+link.count)}</p>
        {link.pending_index_rebuild && <p>{t('索引待恢复','Index recovery pending')}</p>}
        {link.failed && <p>{t('上次更新失败，已保留原资料。','Update failed. Previous materials were kept.')}</p>}
        <p className="om-muted-note">{t('下次检查','Next check')} · {new Date(link.due).toLocaleString(ui)}</p>
        <div className="flex flex-wrap gap-1">
          <button onClick={()=>update.mutate({url:link.url})}>{t('立即更新','Update now')}</button>
          <button onClick={()=>update.mutate({unlink:link.id})}>{t('取消关联','Unlink')}</button>
        </div>
        <p className="om-muted-note">{t('删除的文件不再导入。取消关联会保留其余资料。',
          'Deleted files stay removed. Unlinking keeps the remaining materials.')}</p>
      </section>)}
    </fieldset>}
  </details>
}
