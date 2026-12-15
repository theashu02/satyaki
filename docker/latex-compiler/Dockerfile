FROM oven/bun:1.4.4-slim AS bun-bin

FROM texlive/texlive:latest-medium

COPY --from=bun-bin /usr/local/bin/bun /usr/local/bin/bun

RUN tlmgr update --self \
  && tlmgr install \
    latexmk \
    fontspec \
    luaotfload \
    lualibs \
    luatexbase \
    fontaxes \
    hyperref \
    booktabs \
    tools \
    tcolorbox \
    tikzfill \
    pdfcol \
    environ \
    trimspaces \
    etoolbox \
    pgfplots \
    pgf \
    geometry \
    titlesec \
    enumitem \
    fancyhdr \
    xcolor \
    microtype \
    lastpage \
    parskip \
    graphics \
  && texhash \
  && for sty in \
    fontspec.sty \
    hyperref.sty \
    booktabs.sty \
    longtable.sty \
    tabularx.sty \
    tcolorbox.sty \
    tikzfill.image.sty \
    pgfplots.sty \
    tikz.sty \
    geometry.sty \
    titlesec.sty \
    enumitem.sty \
    fancyhdr.sty \
    xcolor.sty \
    microtype.sty \
    lastpage.sty \
    parskip.sty \
    graphicx.sty; do \
    kpsewhich "$sty" >/dev/null || { echo "Missing LaTeX package: $sty" >&2; exit 1; }; \
  done \
  && command -v latexmk >/dev/null \
  && command -v lualatex >/dev/null \
  && command -v bun >/dev/null

# Harden TeX engine primitives at the kpathsea level (shell escape disabled, paranoid I/O),
# widen log line width for structured parsing, and include TEXMFSYSVAR in TEXMFCACHE.
RUN TEXMF_ROOT="$(kpsewhich -var-value=TEXMFROOT)" \
  && printf '\nshell_escape = f\nopenin_any = p\nopenout_any = p\nmax_print_line = 1000\nerror_line = 254\nhalf_error_line = 238\nTEXMFCACHE = $TEXMFSYSVAR;$TEXMFVAR\n' >> "${TEXMF_ROOT}/texmf.cnf"

# Pre-warm fontconfig and LuaTeX system font caches so read-only runtime compiles stay fast.
RUN TEXMF_SYS_VAR="$(kpsewhich -var-value=TEXMFSYSVAR)" \
  && export TEXMFVAR="${TEXMF_SYS_VAR}" \
  && fc-cache -f \
  && luaotfload-tool --update --force \
  && mkdir -p /tmp/warmup \
  && printf '\\documentclass{article}\n\\usepackage{fontspec,hyperref,booktabs,longtable,tabularx,tcolorbox,pgfplots,tikz,geometry,titlesec,enumitem,fancyhdr,xcolor,microtype,lastpage,parskip,graphicx}\n\\tcbuselibrary{skins,breakable}\n\\pgfplotsset{compat=1.18}\n\\begin{document}Warmup\\end{document}\n' > /tmp/warmup/main.tex \
  && latexmk -lualatex -interaction=nonstopmode -halt-on-error -no-shell-escape -outdir=/tmp/warmup /tmp/warmup/main.tex \
  && rm -rf /tmp/warmup \
  && chmod -R a+rX "${TEXMF_SYS_VAR}" /var/cache/fontconfig

RUN groupadd --gid 1001 latex \
  && useradd --uid 1001 --gid 1001 --no-create-home --home-dir /tmp/jobs --shell /usr/sbin/nologin latex \
  && mkdir -p /app /tmp/jobs \
  && chown -R latex:latex /tmp/jobs \
  && chmod 0755 /app \
  && chmod 0700 /tmp/jobs

COPY server.ts /app/server.ts
RUN chmod 0644 /app/server.ts

USER latex
WORKDIR /app

ENV PORT=4100 \
    LATEX_JOBS_DIR=/tmp/jobs \
    TMPDIR=/tmp/jobs \
    HOME=/tmp/jobs

EXPOSE 4100

CMD ["bun", "run", "/app/server.ts"]
