import { useRef, useState } from "react";
import {
  UploadCloud,
  Database,
  FileSpreadsheet,
  ArrowUpRight,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react";
export type Limits = {
  mb: number;
  rows: number;
  columns: number;
  cells: number;
};
type Props = {
  limits?: Limits;
  busy: boolean;
  progress: number;
  source: boolean;
  file: (f?: File) => void;
  load: (source: string) => void;
};
export default function Ingest({
  limits,
  busy,
  progress,
  source,
  file,
  load,
}: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const [hover, setHover] = useState(false);
  return (
    <div className="ingest">
      <article
        className={"dropArea " + (hover ? "dragging" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          setHover(true);
        }}
        onDragLeave={() => setHover(false)}
        onDrop={(e) => {
          e.preventDefault();
          setHover(false);
          if (!busy) file(e.dataTransfer.files[0]);
        }}
      >
        <div className="uploadIcon">
          {progress ? (
            <LoaderCircle className="rotate" size={26} />
          ) : (
            <UploadCloud size={26} />
          )}
        </div>
        <h2>
          {progress
            ? progress === 100
              ? "Reading your dataset…"
              : "Uploading " + progress + "%"
            : "Drop your dataset here"}
        </h2>
        <p>
          CSV, Excel (.xlsx), JSON or SQLite{" "}
          {limits ? "· Up to " + limits.mb + " MB" : ""}
        </p>
        <input
          hidden
          ref={ref}
          aria-label="Upload dataset"
          type="file"
          accept=".csv,.xlsx,.json,.sqlite,.db,.sqlite3"
          onChange={(e) => {
            file(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {progress ? (
          <progress max={100} value={progress} />
        ) : (
          <button
            className="primary"
            disabled={busy}
            onClick={() => ref.current?.click()}
          >
            Browse files <ArrowUpRight size={16} />
          </button>
        )}
        {limits && (
          <small>
            {limits.rows.toLocaleString("en-US")} rows · {limits.columns}{" "}
            columns · {limits.cells.toLocaleString("en-US")} cells maximum
          </small>
        )}
      </article>
      <article className="sources">
        <h2>Other sources</h2>
        <button disabled={busy} onClick={() => load("sample")}>
          <FileSpreadsheet size={21} />
          <span>
            Load synthetic retail data<small>Indian retail · 24 months</small>
          </span>
          <ArrowUpRight size={16} />
        </button>
        <button disabled={busy || !source} onClick={() => load("postgres")}>
          <Database size={21} />
          <span>
            PostgreSQL
            <small>
              {source
                ? "Import your assigned table"
                : "No table assigned to this workspace"}
            </small>
          </span>
          {source && <CheckCircle2 size={16} />}
        </button>
      </article>
    </div>
  );
}

export function uploadDataset(file: File, setProgress: (n: number) => void) {
  return new Promise<number>((resolve, reject) => {
    const req = new XMLHttpRequest();
    req.open("POST", "/api/upload");
    req.responseType = "json";
    req.upload.onprogress = (e) => {
      if (e.lengthComputable)
        setProgress(Math.max(1, Math.round((e.loaded * 100) / e.total)));
    };
    req.onload = () => {
      if (req.status >= 200 && req.status < 300 && req.response?.id)
        resolve(req.response.id);
      else
        reject(
          Error(
            req.response?.detail ||
              "The server could not import this file. Check the upload limit and try again.",
          ),
        );
    };
    req.onerror = req.onabort = () =>
      reject(Error("Upload interrupted. Check your connection and retry."));
    const body = new FormData();
    body.append("file", file);
    req.send(body);
  });
}
