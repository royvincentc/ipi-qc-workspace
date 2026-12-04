import {useCatalog,useUnsaved,useConfiguration} from './configuration';
import {useContext,useEffect,useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {ArrowRight,ArrowUpRight,Plus,FileText,FlaskConical,RefreshCw,Link2,Clock3,CheckCircle2,FolderOpen} from './components/LabIcons';
import {api} from './api';
import {statusTone} from './workspace';
import {PageTitle,SampleList,useLoad,Session,Notice,Badge,Field,SearchInput,ErrorBox,Loading,Empty,useCanEdit} from './ui';
import {type Category,type Sample} from '../shared/model';
export function SampleDetail(){
  const {config}=useConfiguration();
  const {categories}=useCatalog();
  const {id}=useParams();
  const {data,error}=useLoad(()=>api(`/samples/${id}`),[id]);
  const canEdit=useCanEdit();
  if(!data)return error?<ErrorBox message={error}/>:<Loading/>;
  const s=data.sample as Sample;
  const source=s.source||{};
  const fields=s.fields||{};
  const drafts=data.drafts||[];
  const history=data.history||[];
  const values={
    'ML number':s.ml,
    'Batch / lot':s.batch,
    'Received':s.received,
    'Testing context':s.context||'Not recorded',
    'Source status':s.status||'Not recorded',
    'Source remarks':s.remarks||'Not recorded',
    ...Object.fromEntries(Object.entries(fields)
      .filter(([key])=>!['ml','name','batch','received','status','remarks','context'].includes(key))
      .map(([key,value])=>[
        config.value.sampleTypes.find(type=>type.id===s.category)?.fields.find(field=>field.key===key)?.label
          ||key.replace(/([A-Z])/g,' $1').replace(/^./,letter=>letter.toUpperCase()),
        value,
      ])),
  };
  return <>
    <Link className="back" to="/samples">← Sample lookup</Link>
    <PageTitle glyph="samples" title={s.name||'Incomplete sample'} eyebrow={s.ml} description={`${categories[s.category]||s.category||'Sample type not recorded'} · Batch ${s.batch||'not recorded'}`} action={canEdit?<Link to={`/reports?sample=${s.id}`} className="button primary"><FileText size={18}/> Prepare report</Link>:null}/>
    <div className="sample-detail">
      <aside className="panel sample-attributes" aria-label="Sample attributes">
        <section aria-labelledby="sample-record-title">
          <h2 id="sample-record-title">Sample record</h2>
          <dl className="details">{Object.entries(values).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{key==='Source status'&&s.status?<Badge tone={statusTone(s.status)}>{s.status}</Badge>:value==null||value===''?'—':String(value)}</dd></div>)}</dl>
        </section>
        <section aria-labelledby="sample-source-title">
          <h2 id="sample-source-title">Source location</h2>
          <p>{source.sheet||'No source sheet recorded.'}</p>
          <dl className="details">
            <div><dt>Section</dt><dd>{source.section||'Not recorded'}</dd></div>
            <div><dt>Row</dt><dd>{source.row??'Not recorded'}</dd></div>
            <div><dt>Range</dt><dd>{source.range||'Not recorded'}</dd></div>
            <div><dt>Last observed</dt><dd>{source.observedAt?new Date(source.observedAt).toLocaleString():'Not recorded'}</dd></div>
          </dl>
          {source.url?<a className="button secondary" href={source.url} target="_blank" rel="noreferrer">Open source record <ArrowUpRight size={16}/></a>:null}
        </section>
      </aside>
      <div className="sample-activity">
        <section aria-labelledby="sample-drafts-title">
          <h2 id="sample-drafts-title">Report drafts <small>{drafts.length}</small></h2>
          {drafts.length?drafts.map((draft:any)=><Link className="draft-link" key={draft.id||`${draft.revision}-${draft.updatedAt}`} to={`/reports/${draft.id}`}><FileText size={18} aria-hidden="true"/><strong>Analysis report · revision {draft.revision}</strong><small>{draft.updatedAt?new Date(draft.updatedAt).toLocaleString():'Updated time not recorded'}</small><ArrowRight size={16} aria-hidden="true"/></Link>):<p className="sample-activity-empty">No reports prepared for this sample.</p>}
        </section>
        <section aria-labelledby="sample-history-title">
          <h2 id="sample-history-title">Source history <small>{history.length}</small></h2>
          {history.length?<ol className="sample-timeline">{history.map((entry:any,index:number)=><li key={entry.created_at||index}><time>{entry.created_at?new Date(entry.created_at).toLocaleString():'Unrecorded time'}</time><span>Observed in {entry.data?.sheet||'a source sheet not recorded'}, row {entry.data?.row??'not recorded'}</span></li>)}</ol>:<p className="sample-activity-empty">No source changes recorded.</p>}
        </section>
      </div>
    </div>
  </>;
}
