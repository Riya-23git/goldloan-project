/**
 * ============================================================================
 * LIST SCREEN
 * ============================================================================
 *
 * The template behind every "browse records" page: loans, customers, users,
 * branches, payments. Roughly half the remaining screens are this component
 * with a different column set.
 *
 * WHY IT EXISTS
 *   The old app had five near-identical list screens, each 1,300–2,200 lines,
 *   each with its own search box, its own filter state and its own bugs. None
 *   of them paginated — every one fetched every row for the branch and
 *   rendered the lot (weak-point #21). That is invisible at 186 loans and a
 *   locked-up tab at 20,000.
 *
 * WHAT IT DOES
 *   Server-side pagination, sorting and search against the paged endpoints
 *   added in utils/Pagination.js. Debounced search. URL-free state, so a
 *   screen can drop it in without a router change.
 *
 * WHAT IT DELIBERATELY DOESN'T DO
 *   No client-side filtering. With pagination the client only holds one page,
 *   so filtering here would silently search a subset — the kind of bug where
 *   a clerk concludes a customer doesn't exist.
 */

import React, { useState, useEffect, useCallback, useRef } from "react";

import Api from "../../api/api";
import { toast } from "../../utils/toast";
import {
  Panel, Table, Button, Input, Loading, Empty, Pill,
} from "./index";

/**
 * @param {string}   endpoint     e.g. "/loans"
 * @param {Array}    columns      Table column definitions
 * @param {Object}   [params]     extra query params (status filters etc.)
 * @param {string}   [searchLabel]
 * @param {string}   [sort]       default sort column
 * @param {Function} [onRowClick]
 * @param {string}   [title]
 * @param {React.ReactNode} [actions]
 * @param {string}   [empty]
 */
export default function ListScreen({
  endpoint,
  columns,
  params = {},
  searchLabel = "Search",
  searchPlaceholder = "Name, phone or number",
  sort,
  order = "DESC",
  onRowClick,
  title,
  actions,
  empty,
  rowKey,
  limit = 50,
}) {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [loading, setLoading] = useState(true);

  // Debounce the search so typing doesn't fire a request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search);
      setPage(1); // a new search always starts at the first page
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  // Serialise extra params so the effect doesn't re-fire on every render from
  // a new object identity.
  const paramKey = JSON.stringify(params);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await Api.get(endpoint, {
        params: {
          page,
          limit,
          sort,
          order,
          search: debounced || undefined,
          ...JSON.parse(paramKey),
        },
      });
      setRows(data?.data ?? []);
      setPagination(data?.pagination ?? null);
    } catch (err) {
      toast.fromError(err, "Could not load this list");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [endpoint, page, limit, sort, order, debounced, paramKey]);

  useEffect(() => { load(); }, [load]);

  const total = pagination?.total ?? rows.length;
  const totalPages = pagination?.total_pages ?? 1;

  return (
    <Panel
      title={title}
      aside={
        <div className="list-tools">
          <Input
            type="search"
            aria-label={searchLabel}
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="list-search"
          />
          {actions}
        </div>
      }
      flush
    >
      {loading ? (
        <Loading rows={6} />
      ) : !rows.length ? (
        <Empty>
          {debounced
            ? `Nothing matches “${debounced}”.`
            : empty || "Nothing here yet."}
        </Empty>
      ) : (
        <>
          <Table
            caption={title}
            columns={columns}
            rows={rows}
            rowKey={rowKey}
            onRowClick={onRowClick}
          />

          {totalPages > 1 && (
            <nav className="list-pager" aria-label="Pagination">
              <span className="ui-hint">
                {(pagination.page - 1) * pagination.limit + 1}–
                {Math.min(pagination.page * pagination.limit, total)} of {total}
              </span>
              <div className="list-pager-controls">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!pagination.has_previous}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="ui-hint num">
                  {pagination.page} / {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!pagination.has_next}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
    </Panel>
  );
}
