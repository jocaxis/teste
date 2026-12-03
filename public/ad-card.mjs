export function make(tag,text,cls){
 const item=document.createElement(tag);
 if(text)item.textContent=text;
 if(cls)item.className=cls;
 return item;
}
export function adCard({brand,title,link},image){
 const card=make('a',null,'ad-card');
 if(link){card.href=link;card.target='_blank';card.rel='sponsored noopener noreferrer';}
 const img=make('img');img.alt='';img.src=image;
 card.append(make('small','Publicidade · '+brand),img,make('strong',title));
 return card;
}
