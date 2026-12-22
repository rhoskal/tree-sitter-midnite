{
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";

  outputs =
    { self, nixpkgs }:
    let
      supportedSystems = [
        "x86_64-darwin"
        "x86_64-linux"
        "aarch64-darwin"
        "aarch64-linux"
      ];

      forEachSupportedSystem =
        f:
        nixpkgs.lib.genAttrs supportedSystems (
          system:
          f {
            pkgs = import nixpkgs { inherit system; };
          }
        );
    in
    {
      devShells = forEachSupportedSystem (
        { pkgs }:
        {
          # mkShell includes the native C toolchain used by tree-sitter test.
          default = pkgs.mkShell {
            packages = with pkgs; [
              just
              neovim-unwrapped
              nixd
              nixfmt
              nodejs_26
              (pnpm_12.override { nodejs-slim = nodejs_26; })
              tree-sitter
            ];

            shellHook = ''
              export PNPM_HOME="$PWD/.nix-pnpm"
            '';
          };
        }
      );
    };
}
