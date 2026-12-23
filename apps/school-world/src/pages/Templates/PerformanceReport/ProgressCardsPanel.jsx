import React, { useState } from "react";
import { Printer } from "lucide-react";
import { apiGet } from "../../../api.js";

/**
 * Rendered by PerformanceReportPage.jsx on the Progress cards tab.
 * The lab HTML at lab/performance-report/index.html hardcodes subjects and is not used.
 * This panel only displays the JSON from GET /api/v1/reports/progress-cards.
 */

function queryValue(value) {
  return encodeURIComponent(String(value || "").trim());
}

export default function ProgressCardsPanel({ text, classNames, years }) {
  const [className, setClassName] = useState(classNames[0] || "");
  const [section, setSection] = useState("");
  const [academicYear, setAcademicYear] = useState(years[0] || "");
  const [term, setTerm] = useState("");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadCards(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const path = "/v1/reports/progress-cards?className=" + queryValue(className)
        + "&section=" + queryValue(section)
        + "&academicYear=" + queryValue(academicYear)
        + "&term=" + queryValue(term);
      setReport(await apiGet(path));
    } catch (loadError) {
      setReport(null);
      setError(loadError?.message || text("Progress cards could not be loaded."));
    } finally {
      setLoading(false);
    }
  }

  const sections = report ? [...new Set(report.cards.flatMap(card => card.subjects.map(row => row.section)))] : [];

  return (
    <section className="pr-panel pr-progress-cards">
      <div className="pr-panel-header">
        <div>
          <h3>{text("Progress cards")}</h3>
          <p>{text("Cards use the board saved for this institute, the school name and logo, the class subject list, and the marks saved for that class.")}</p>
        </div>
      </div>
      <form className="pr-filters" onSubmit={loadCards}>
        <label className="pr-field">{text("Class")}
          <input list="progress-card-classes" value={className} onChange={event => setClassName(event.target.value)} required placeholder={text("Class name as saved")} />
          <datalist id="progress-card-classes">{classNames.map(name => <option key={name} value={name} />)}</datalist>
        </label>
        <label className="pr-field">{text("Section")}
          <input value={section} onChange={event => setSection(event.target.value)} placeholder={text("Optional")} />
        </label>
        <label className="pr-field">{text("Academic year")}
          <input list="progress-card-years" value={academicYear} onChange={event => setAcademicYear(event.target.value)} placeholder={text("Current session if blank")} />
          <datalist id="progress-card-years">{years.map(year => <option key={year} value={year} />)}</datalist>
        </label>
        <label className="pr-field">{text("Term")}
          <input value={term} onChange={event => setTerm(event.target.value)} placeholder={text("Optional")} />
        </label>
        <div className="pr-field"><span>{text("Report actions")}</span>
          <div className="pr-inline-meta">
            <button type="submit" className="pr-button pr-button-primary" disabled={loading}>{loading ? text("Loading…") : text("Load cards")}</button>
            <button type="button" className="pr-button" onClick={() => window.print()} disabled={!report?.cards?.length}><Printer size={15} />{text("Print cards")}</button>
          </div>
        </div>
      </form>
      {error && <div className="pr-notice pr-notice-error" role="alert"><span>{error}</span></div>}
      {report && (
        <div className="pr-progress-sheet">
          {report.cards.length === 0 && <p className="pr-field-help">{text("No students in this class for the selected session.")}</p>}
          {report.cards.map(card => (
            <article className="pr-report-card" key={card.studentId}>
              <header className="pr-report-card-head">
                {report.logoDataUrl ? <img src={report.logoDataUrl} alt="" /> : null}
                <div>
                  <h4>{report.schoolName}</h4>
                  {report.address ? <p>{report.address}</p> : null}
                  <p>{report.boardName}{report.boardNameHi ? " · " + report.boardNameHi : ""}</p>
                  {report.affiliationNo ? <p>{text("Affiliation")} {report.affiliationNo}</p> : null}
                  <p>{report.title} · {report.sessionName} · {card.className}{card.section ? " · " + card.section : ""}</p>
                </div>
              </header>
              <p className="pr-report-card-student"><strong>{card.name}</strong> · {text("Admission")} {card.admissionNo || "—"} · {text("Roll")} {card.roll || "—"}{card.dob ? " · " + text("Date of birth") + " " + card.dob : ""}</p>
              {sections.map(sectionName => {
                const rows = card.subjects.filter(row => row.section === sectionName);
                if (!rows.length) return null;
                return (
                  <table className="pr-table pr-report-card-table" key={sectionName}>
                    <caption>{sectionName}</caption>
                    <thead><tr><th>{text("Subject")}</th><th>{text("Assessments")}</th><th>{text("Marks")}</th><th>{text("Percent")}</th><th>{text("Grade")}</th><th>{text("Status")}</th></tr></thead>
                    <tbody>
                      {rows.map(row => (
                        <tr key={row.name}>
                          <td>{row.name}{row.note ? <span className="pr-secondary">{row.note}</span> : null}</td>
                          <td>{row.components.length ? row.components.map(part => part.label + ": " + (part.absent ? text("Absent") : part.marks == null ? "—" : part.marks + "/" + part.maxMarks)).join("; ") : "—"}</td>
                          <td>{row.marks == null ? "—" : row.marks + " / " + row.maxMarks}</td>
                          <td>{row.percent == null ? "—" : row.percent}</td>
                          <td>{row.grade || "—"}</td>
                          <td>{row.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })}
              {card.coScholastic.length > 0 && (
                <table className="pr-table pr-report-card-table">
                  <caption>{text("Co-scholastic")}</caption>
                  <thead><tr><th>{text("Aspect")}</th><th>{text("Grade")}</th><th>{text("Remark")}</th></tr></thead>
                  <tbody>{card.coScholastic.map(row => <tr key={row.aspect + row.remark}><td>{row.aspect}</td><td>{row.grade || "—"}</td><td>{row.remark || "—"}</td></tr>)}</tbody>
                </table>
              )}
              {card.attendance && <p>{text("Present days")}: {card.attendance.presentDays}</p>}
              {card.division ? <p>{text("Division")}: {card.division}{card.aggregatePercent == null ? "" : " (" + card.aggregatePercent + "%)"}</p> : null}
              {card.divisionNote ? <p>{card.divisionNote}</p> : null}
              <footer>
                {report.notes.map(note => <p key={note}>{note}</p>)}
                <p>{report.disclaimer}</p>
              </footer>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
