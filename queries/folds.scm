; Fold the syntax, not the indentation: branches align with `match` and
; `handle`, and a pipeline can follow `end`.
[
  (doc_comment)+
  (module_declaration)
  (import_declaration)
  (declaration)
  (function_signature)
  (if_expression)
  (lambda_expression)
  (match_expression)
  (match_branch)
  (handle_expression)
  (handler_branch)
  (list_expression)
  (multiline_string)
] @fold

; The let_expression node includes the result. Capture both delimiters in
; one match so Neovim folds just the bindings, through `in`.
(let_expression "let" @fold "in" @fold)

; Local bindings are not members of the top-level declaration supertype.
(let_expression [
  (function_declaration)
  (value_declaration)
  (pattern_binding)
  (fallible_binding)
] @fold)
