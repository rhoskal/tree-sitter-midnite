-- Exercise the same parser and query lookup as a Neovim installation.
vim.opt.runtimepath:prepend(arg[1])

local function check(file, ranges)
  vim.cmd.edit('test/neovim/' .. file)
  vim.bo.filetype = 'midnite'
  local tree = vim.treesitter.get_parser(0):parse()[1]
  assert(not tree:root():has_error(), file .. ': invalid syntax')

  vim.wo.foldexpr = 'v:lua.vim.treesitter.foldexpr()'
  vim.wo.foldmethod = 'expr'
  vim.wo.foldlevel = 99
  vim.cmd('normal! zx')

  local depth = {}
  for _, range in ipairs(ranges) do
    local first, last = range[1], range[2]
    vim.api.nvim_win_set_cursor(0, { first, 0 })
    vim.cmd('normal! zc')
    local from, to = vim.fn.foldclosed(first), vim.fn.foldclosedend(first)
    assert(
      from == first and to == last,
      ('%s: expected fold %d–%d, got %d–%d'):format(file, first, last, from, to)
    )
    vim.cmd('normal! zo')
    for line = first, last do
      depth[line] = (depth[line] or 0) + 1
    end
  end

  -- Catch extra folds, including keywords inside the multiline string.
  for line = 1, vim.api.nvim_buf_line_count(0) do
    local actual, expected = vim.fn.foldlevel(line), depth[line] or 0
    assert(
      actual == expected,
      ('%s:%d: expected depth %d, got %d'):format(file, line, expected, actual)
    )
  end
  print(('%s: %d folds passed'):format(file, #ranges))
end

check('with_lines.nite', {
  { 1, 16 }, -- function, including the trailing pipeline
  { 2, 7 }, -- let through in, not the result
  { 3, 6 }, -- local binding
  { 8, 15 }, -- handle through its own end, not |> Pair.first()
  { 9, 14 }, -- handler branch
  { 10, 14 }, -- inner match
})

check('blocks.nite', {
  { 1, 2 }, -- documentation
  { 3, 6 }, -- module header
  { 9, 11 }, -- type
  { 14, 16 }, -- constraint
  { 19, 21 }, -- effect
  { 24, 33 }, -- function
  { 25, 33 }, -- lambda
  { 26, 33 }, -- match
  { 28, 32 }, -- match branch
  { 29, 32 }, -- conditional
  { 36, 43 }, -- top-level value
  { 37, 43 }, -- list
  { 38, 42 }, -- multiline string
})
