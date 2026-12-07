# Zhaorui Lin · 个人主页

主页地址：https://ivy-vivi.github.io/

GRASE 互动游戏：https://ivy-vivi.github.io/grase/

根据林照芮提供的简历制作，沿用 [AlexanderTsui 主页](https://alexandertsui.github.io/) 的布局与视觉风格，并保留模板的 MIT 许可证。页面包含 About Me、News、Competition Experience、Honors and Awards、Education、Skills；不包含 Research Projects。

## 修改内容

- `index.html`：个人介绍、邮箱、竞赛经历、获奖、教育与技能。
- `assets/style.css`：配色、布局及移动端样式。
- `assets/main.js`：导航随滚动高亮。
- `assets/favicon.svg`：姓名首字母图标。当前头像也使用姓名首字母，可按需换成个人照片。
- `grase/`：GRASE「猜猜哪个是真的？」互动游戏，包含页面、脚本、字体与 27 对图片。主页的个人链接和 News 均提供入口。

网站为静态页面，无需安装依赖。直接打开 `index.html` 即可预览；`npm run build` 会校验并生成 `dist/`。GitHub Pages 可选择从 `main` 分支的根目录发布。原始简历 PDF 未放入网站，公开联系方式为邮箱。

`npm run build` 同时校验游戏资源并复制到 `dist/grase/`。更新游戏时替换 `grase/` 内的静态文件，提交到 `main` 后由 GitHub Pages 自动发布。

## 来源与许可

- 视觉模板：[AlexanderTsui/AlexanderTsui.github.io](https://github.com/AlexanderTsui/AlexanderTsui.github.io)，基于 Academic Pages / Minimal Mistakes，MIT 许可证见 `LICENSE`。
- Space Grotesk 字体：SIL Open Font License，见 `assets/OFL.txt`。
- 西安交通大学校徽：取自参考模板，用于标识教育经历，相关权利归学校所有。
- 个人履历内容依据用户提供的简历整理；MIT 许可不授予冒用个人身份或校徽的权利。
